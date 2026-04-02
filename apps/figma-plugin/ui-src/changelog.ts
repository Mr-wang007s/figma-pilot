export interface ChangelogEntry {
  version: string;
  date: string;
  changes: string[];
}

export const changelog: ChangelogEntry[] = [
  {
    version: '0.3.0',
    date: '2026-04-01',
    changes: [
      '- Remove Header component and integrate version & status indicator into connection card',
      'Improve UI layout consistency and visual hierarchy',
    ],
  },
  {
    version: '0.2.0',
    date: '2026-04-01',
    changes: [
      'Initial release of Design Pilot',
      'MCP server connection with auto-reconnect',
      'Real-time activity log with WebSocket streaming',
      'One-click MCP configuration copy',
      'Dark mode UI with compact card layout',
      'Dev mode toolbar for custom base URL',
      'Dynamic version display from package.json',
      'Changelog viewer in plugin UI',
    ],
  },
];
