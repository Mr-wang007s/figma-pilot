import { Injectable, Logger } from '@nestjs/common';
import type { CommandSender } from '@vibe-design/mcp-server';
import { CommandType } from '@vibe-design/shared';

/**
 * ContextInjector — gathers lightweight Figma editor state
 * before each Agent turn.
 *
 * Responsibilities:
 * - Send GET_EDITOR_STATE command to get current file, page, selection
 * - If there's a selection, send SNAPSHOT_LAYOUT to get layout info
 * - Format the context for injection into the system prompt
 *
 * Design system details (components, variables, styles) are NOT
 * pre-loaded here — the LLM fetches them on-demand via MCP tools.
 */
@Injectable()
export class ContextInjector {
  private readonly logger = new Logger(ContextInjector.name);

  /**
   * Build editor context by querying the Figma plugin.
   *
   * @param sender - CommandSender scoped to the user's token
   * @returns Editor state object, or null if gathering fails
   */
  async buildContext(sender: CommandSender): Promise<EditorContext | null> {
    try {
      // Step 1: Get editor state (file name, current page, selection)
      this.logger.log('[Context] Step 1: GET_EDITOR_STATE...');
      const editorState = await sender.sendCommand(
        CommandType.GET_EDITOR_STATE,
        { include_schema: false },
      ) as Record<string, unknown>;

      if (!editorState) {
        this.logger.warn('[Context] GET_EDITOR_STATE returned empty result');
        return null;
      }

      this.logger.log(`[Context] Step 1 OK: keys=${Object.keys(editorState).join(',')}`);

      const context: EditorContext = {
        editorState,
        selection: undefined,
      };

      // Step 2: If there's a selection, get layout snapshot for selected nodes
      const selection = editorState.selection as Array<{ id: string }> | undefined;
      if (selection?.length) {
        this.logger.log(`[Context] Step 2: SNAPSHOT_LAYOUT for ${selection.length} selected node(s)...`);
        try {
          const firstSelectedId = selection[0].id;
          const layoutSnapshot = await sender.sendCommand(
            CommandType.SNAPSHOT_LAYOUT,
            { nodeId: firstSelectedId, maxDepth: 1 },
          );
          context.selection = layoutSnapshot as unknown[];
          this.logger.log('[Context] Step 2 OK');
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          this.logger.warn(`[Context] Step 2 SNAPSHOT_LAYOUT failed (non-fatal): ${msg}`);
        }
      } else {
        this.logger.log('[Context] Step 2: No selection, skipping SNAPSHOT_LAYOUT');
      }

      return context;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`[Context] Context gathering FAILED: ${msg}`);
      return null;
    }
  }

  /**
   * Format editor context as a string section for the system prompt.
   */
  formatContextForPrompt(context: EditorContext): string {
    let section = '## Current Editor State\n```json\n';
    section += JSON.stringify(context.editorState, null, 2);
    section += '\n```';

    if (context.selection) {
      section += '\n\n## Selected Node Layout\n```json\n';
      section += JSON.stringify(context.selection, null, 2);
      section += '\n```';
    }

    return section;
  }
}

/**
 * Editor context gathered from the Figma plugin.
 */
export interface EditorContext {
  editorState: Record<string, unknown>;
  selection?: unknown[];
}
