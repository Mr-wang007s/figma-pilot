import { MessageSquare, Plug } from 'lucide-react';
import { FEATURE_FLAGS } from '../config';

export type TabId = 'chat' | 'mcp';

interface TabBarProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
}

const allTabs: { id: TabId; label: string; icon: typeof MessageSquare }[] = [
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'mcp', label: 'MCP', icon: Plug },
];

export function TabBar({ activeTab, onTabChange }: TabBarProps) {
  const tabs = allTabs.filter((tab) => {
    if (tab.id === 'chat' && !FEATURE_FLAGS.enableChat) return false;
    return true;
  });

  return (
    <div className="flex border-b border-zinc-800/60 bg-surface-0">
      {tabs.map((tab) => {
        const isActive = activeTab === tab.id;
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={`flex flex-1 items-center justify-center gap-1.5 px-3 py-2 text-[11px] font-medium tracking-wide transition-all duration-200 ${
              isActive
                ? 'border-b-2 border-blue-500 text-blue-400'
                : 'border-b-2 border-transparent text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Icon size={13} strokeWidth={isActive ? 2 : 1.5} />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
