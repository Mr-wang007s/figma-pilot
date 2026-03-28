// Command handler registry

type Handler = (params: Record<string, unknown>) => Promise<unknown>;

const handlers = new Map<string, Handler>();

export function registerHandler(command: string, handler: Handler): void {
  handlers.set(command, handler);
}

export async function handleCommand(command: string, params: Record<string, unknown>): Promise<unknown> {
  const handler = handlers.get(command);
  if (!handler) {
    throw Object.assign(new Error(`Unknown command: ${command}`), { code: 'PARSE_ERROR' });
  }
  return handler(params);
}

// Import and register all handlers
import { registerEditorStateHandlers } from './editor-state.js';
import { registerViewportHandlers } from './viewport.js';
import { registerBatchGetHandlers } from './batch-get.js';
import { registerBatchDesignHandlers } from './batch-design.js';
import { registerScreenshotHandlers } from './screenshot.js';
import { registerLayoutHandlers } from './layout.js';
import { registerStylesHandlers } from './styles.js';
import { registerVariablesHandlers } from './variables.js';
import { registerCanvasHandlers } from './canvas.js';
import { registerPropertiesHandlers } from './properties.js';
import { registerExportHandlers } from './export.js';

registerEditorStateHandlers();
registerViewportHandlers();
registerBatchGetHandlers();
registerBatchDesignHandlers();
registerScreenshotHandlers();
registerLayoutHandlers();
registerStylesHandlers();
registerVariablesHandlers();
registerCanvasHandlers();
registerPropertiesHandlers();
registerExportHandlers();
