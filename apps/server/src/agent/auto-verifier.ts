import { Injectable, Logger } from '@nestjs/common';
import type { CommandSender } from '@vibe-design/mcp-server';
import { CommandType } from '@vibe-design/shared';
import type { LayoutProblem, AgentSSEEvent } from '@vibe-design/shared';

/**
 * Tools that cause visual modifications and should trigger auto-verification.
 */
const VISUAL_MODIFICATION_TOOLS = new Set([
  'batch_design',
  'set_variables',
  'replace_all_matching_properties',
]);

/**
 * Result of automatic verification after a visual modification.
 */
export interface VerifyResult {
  /** Base64-encoded screenshot of the affected area */
  screenshot?: {
    base64: string;
    nodeId: string;
  };
  /** Layout problems detected by SNAPSHOT_LAYOUT */
  layoutProblems?: LayoutProblem[];
}

/**
 * AutoVerifier — automatically verifies visual changes via screenshots
 * and layout checks after tool execution.
 *
 * Responsibilities:
 * - Detect whether a tool call is a visual modification
 * - After visual modifications, capture a screenshot (GET_SCREENSHOT)
 * - Run SNAPSHOT_LAYOUT to detect layout problems
 * - Yield verify_screenshot / verify_layout SSE events
 * - Feed verification results back to the LLM for self-correction
 */
@Injectable()
export class AutoVerifier {
  private readonly logger = new Logger(AutoVerifier.name);

  /**
   * Check if a tool name is a visual modification tool.
   */
  isVisualModification(toolName: string): boolean {
    return VISUAL_MODIFICATION_TOOLS.has(toolName);
  }

  /**
   * Run verification after a visual modification tool call.
   *
   * @param sender - CommandSender scoped to the user's token
   * @param toolName - Name of the tool that was executed
   * @param toolArgs - Parsed arguments of the tool call
   * @returns VerifyResult with screenshot and/or layout problems
   */
  async verify(
    sender: CommandSender,
    toolName: string,
    toolArgs: unknown,
  ): Promise<VerifyResult> {
    if (!this.isVisualModification(toolName)) return {};

    const result: VerifyResult = {};

    // Determine which node to screenshot and layout-check
    const targetNodeId = this.extractTargetNodeId(toolName, toolArgs);

    // Step 1: Capture screenshot
    if (targetNodeId) {
      try {
        const screenshotResult = await sender.sendCommand(
          CommandType.GET_SCREENSHOT,
          { nodeId: targetNodeId, scale: 1 },
        ) as { base64: string; format: string; size: number };

        if (screenshotResult?.base64) {
          result.screenshot = {
            base64: screenshotResult.base64,
            nodeId: targetNodeId,
          };
        }
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        this.logger.warn(`GET_SCREENSHOT failed during verification: ${msg}`);
      }
    }

    // Step 2: Check layout for problems
    try {
      const layoutResult = await sender.sendCommand(
        CommandType.SNAPSHOT_LAYOUT,
        {
          nodeId: targetNodeId ?? undefined,
          problemsOnly: true,
        },
      ) as { problems?: LayoutProblem[] } | LayoutProblem[];

      const problems = Array.isArray(layoutResult)
        ? layoutResult
        : layoutResult?.problems ?? [];

      if (problems.length > 0) {
        result.layoutProblems = problems;
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`SNAPSHOT_LAYOUT failed during verification: ${msg}`);
    }

    return result;
  }

  /**
   * Generate SSE events from a verification result.
   */
  *generateEvents(verifyResult: VerifyResult): Generator<AgentSSEEvent> {
    if (verifyResult.screenshot) {
      yield {
        event: 'verify_screenshot',
        data: {
          base64: verifyResult.screenshot.base64,
          nodeId: verifyResult.screenshot.nodeId,
          analysis: 'Auto-verification screenshot captured after visual modification.',
        },
      };
    }

    if (verifyResult.layoutProblems && verifyResult.layoutProblems.length > 0) {
      yield {
        event: 'verify_layout',
        data: {
          problems: verifyResult.layoutProblems,
          analysis: `Detected ${verifyResult.layoutProblems.length} layout problem(s) after modification.`,
        },
      };
    }
  }

  /**
   * Format verification results as text for injection into the LLM message history.
   * This allows the LLM to self-correct if it detects issues.
   */
  formatForLLM(verifyResult: VerifyResult): string {
    const parts: string[] = [];

    if (verifyResult.screenshot) {
      parts.push(`[Auto-Verification] Screenshot captured for node ${verifyResult.screenshot.nodeId}.`);
    }

    if (verifyResult.layoutProblems && verifyResult.layoutProblems.length > 0) {
      parts.push(`[Auto-Verification] Detected ${verifyResult.layoutProblems.length} layout problem(s):`);
      for (const problem of verifyResult.layoutProblems) {
        parts.push(`  - ${problem.type}: "${problem.nodeName}" (${problem.nodeId}) — ${problem.details}`);
      }
      parts.push('Please review these issues and consider fixing them.');
    } else {
      parts.push('[Auto-Verification] No layout problems detected.');
    }

    return parts.join('\n');
  }

  /**
   * Extract the most relevant node ID from tool arguments for verification targeting.
   */
  private extractTargetNodeId(toolName: string, toolArgs: unknown): string | null {
    if (!toolArgs || typeof toolArgs !== 'object') return null;
    const args = toolArgs as Record<string, unknown>;

    switch (toolName) {
      case 'batch_design': {
        // Parse operations string to find the first created/modified node parent
        const operations = typeof args.operations === 'string' ? args.operations : '';
        // Try to extract a parent ID from the first operation (e.g., from I("parentId", ...))
        const parentMatch = operations.match(/[ICR]\("([^"]+)"/);
        if (parentMatch) return parentMatch[1];
        // Try to extract a target ID from Update/Delete (e.g., U("nodeId", ...))
        const targetMatch = operations.match(/[UD]\("([^"]+)"/);
        if (targetMatch) return targetMatch[1];
        return null;
      }

      case 'set_variables':
      case 'replace_all_matching_properties':
        // These tools apply broadly; use nodeId if provided
        return (args.nodeId as string) ?? null;

      default:
        return null;
    }
  }
}
