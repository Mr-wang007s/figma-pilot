import { useMemo } from 'react';
import { Terminal, Clipboard, Check } from 'lucide-react';

interface McpConfigCardProps {
  mcpUrl: string;
  isCopied: boolean;
  onCopy: () => void;
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function McpConfigCard({ mcpUrl, isCopied, onCopy }: McpConfigCardProps) {
  const codeHtml = useMemo(() => {
    let html = '<span class="json-bracket">{</span>\n';
    html += '  <span class="json-key">"mcpServers"</span>: <span class="json-bracket">{</span>\n';
    html += '    <span class="json-key">"design-pilot"</span>: <span class="json-bracket">{</span>\n';
    html += `      <span class="json-key">"url"</span>: <span class="json-url">"${escapeHtml(mcpUrl)}"</span>\n`;
    html += '    <span class="json-bracket">}</span>\n';
    html += '  <span class="json-bracket">}</span>\n';
    html += '<span class="json-bracket">}</span>';
    return html;
  }, [mcpUrl]);

  return (
    <section
      className="relative overflow-hidden rounded-xl border border-subtle bg-surface-1 transition-colors duration-200 hover:border-muted animate-slide-up"
      style={{ animationDelay: '0.1s' }}
    >
      {/* Gradient top border */}
      <div className="absolute inset-x-0 top-0 z-10 h-px bg-gradient-to-r from-transparent via-blue-500/10 to-transparent" />

      {/* Header */}
      <div className="flex items-center justify-between border-b border-zinc-800/40 px-3.5 py-2.5">
        <div className="flex items-center gap-1.5">
          <Terminal size={12} className="text-zinc-600" />
          <span className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
            MCP Configuration
          </span>
        </div>
        <button
          onClick={onCopy}
          className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-[10px] font-medium transition-all duration-200 ${
            isCopied
              ? 'border border-signal-on/30 bg-signal-on-soft text-signal-on'
              : 'border border-subtle bg-transparent text-zinc-500 hover:border-blue-500/40 hover:bg-accent-soft hover:text-blue-400'
          }`}
        >
          {isCopied ? <Check size={12} /> : <Clipboard size={12} />}
          {isCopied ? 'Copied!' : 'Copy'}
        </button>
      </div>

      {/* Code block */}
      <div className="overflow-y-auto px-3.5 py-3">
        <pre
          id="mcpCode"
          className="font-mono text-[10px] leading-relaxed text-zinc-400"
          dangerouslySetInnerHTML={{ __html: codeHtml }}
        />
      </div>
    </section>
  );
}
