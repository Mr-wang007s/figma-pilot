import { Injectable, Logger } from '@nestjs/common';
import type { CommandSender } from '@vibe-design/mcp-server';
import { CommandType } from '@vibe-design/shared';

/**
 * ContextInjector — automatically gathers Figma editor state
 * before each Agent turn.
 *
 * Responsibilities:
 * - Send GET_EDITOR_STATE command to get current file, page, selection
 * - If there's a selection, send SNAPSHOT_LAYOUT to get layout info
 * - Format the context for injection into the system prompt
 *
 * This enriches the Agent's awareness so it doesn't need to
 * manually call get_editor_state at the start of every conversation.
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
        designSystemSummary: undefined,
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

      // Step 3: Gather design system summary (counts only — lightweight)
      this.logger.log('[Context] Step 3: Gathering design system summary...');
      context.designSystemSummary = await this.gatherDesignSystemSummary(sender);
      this.logger.log(`[Context] Step 3 done: ${context.designSystemSummary ?? '(none)'}`);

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

    if (context.designSystemSummary) {
      section += `\n\n## Design System\n${context.designSystemSummary}`;
    }

    if (context.selection) {
      section += '\n\n## Selected Node Layout\n```json\n';
      section += JSON.stringify(context.selection, null, 2);
      section += '\n```';
    }

    return section;
  }

  /**
   * Gather a lightweight design system summary (counts only).
   * Each query is independent — failures are non-fatal.
   */
  private async gatherDesignSystemSummary(sender: CommandSender): Promise<string | undefined> {
    const parts: string[] = [];

    // Parallel fetch — all 3 queries are independent
    const [compsResult, varsResult, stylesResult] = await Promise.allSettled([
      sender.sendCommand(CommandType.GET_LOCAL_COMPONENTS),
      sender.sendCommand(CommandType.GET_VARIABLES),
      sender.sendCommand(CommandType.GET_LOCAL_STYLES),
    ]);

    if (compsResult.status === 'fulfilled') {
      const comps = compsResult.value as { components?: unknown[] };
      const count = Array.isArray(comps?.components) ? comps.components.length : 0;
      if (count > 0) parts.push(`${count} components`);
    }

    if (varsResult.status === 'fulfilled') {
      const vars = varsResult.value as { collections?: Array<{ name: string; variableIds?: string[] }> };
      const collections = Array.isArray(vars?.collections) ? vars.collections : [];
      if (collections.length > 0) {
        const totalVars = collections.reduce((sum, c) => sum + (c.variableIds?.length ?? 0), 0);
        parts.push(`${collections.length} variable collections (${totalVars} vars)`);
      }
    }

    if (stylesResult.status === 'fulfilled') {
      const styles = stylesResult.value as {
        paintStyles?: unknown[];
        textStyles?: unknown[];
        effectStyles?: unknown[];
        gridStyles?: unknown[];
      };
      const counts: string[] = [];
      if (styles?.paintStyles?.length) counts.push(`${styles.paintStyles.length} paint`);
      if (styles?.textStyles?.length) counts.push(`${styles.textStyles.length} text`);
      if (styles?.effectStyles?.length) counts.push(`${styles.effectStyles.length} effect`);
      if (counts.length > 0) parts.push(`${counts.join(', ')} styles`);
    }

    if (parts.length === 0) return undefined;
    return `Design system: ${parts.join(', ')}. Use \`get_local_components()\`, \`get_variables()\`, \`get_local_styles()\` for details.`;
  }
}

/**
 * Editor context gathered from the Figma plugin.
 */
export interface EditorContext {
  editorState: Record<string, unknown>;
  selection?: unknown[];
  designSystemSummary?: string;
}
