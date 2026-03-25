import type { ZodRawShape } from 'zod';
import type { CommandSender, ToolDefinition } from '@vibe-design/mcp-server';
import type {
  AgentContext,
  AgentSSEEvent,
  ChatMessage,
  FunctionDefinition,
  ToolCallInfo,
} from '@vibe-design/shared';
import {
  MAX_AGENT_TURNS,
  MAX_TOOL_CALLS_PER_TURN,
  MAX_CONSECUTIVE_FAILURES,
} from '@vibe-design/shared';
import type { AIProvider } from './providers/provider.interface.js';
import { AGENT_INSTRUCTIONS } from './agent-instructions.js';
import { executeToolCall, getFunctionDefinitions, toolResultToText } from './tool-adapter.js';
import type { ContextInjector } from './context-injector.js';
import type { AutoVerifier } from './auto-verifier.js';

/**
 * Core Agent Loop — the heart of the AI Design Agent.
 *
 * Implements the Observe → Plan → Execute → Verify cycle:
 * 1. Build messages array (system prompt + conversation history + user message)
 * 2. Call AIProvider.chatCompletion() in streaming mode
 * 3. Yield SSE events for text_delta (token) and tool_calls (tool_start)
 * 4. Execute tool calls via CommandSender
 * 5. Feed tool results back to LLM
 * 6. Loop until LLM finishes (stop) or guardrails trigger
 *
 * Guardrails:
 * - MAX_AGENT_TURNS: Maximum reasoning cycles
 * - MAX_TOOL_CALLS_PER_TURN: Maximum tool calls per LLM turn
 * - MAX_CONSECUTIVE_FAILURES: Stop after N consecutive tool failures
 */
export class AgentLoop {
  private readonly provider: AIProvider;
  private readonly sender: CommandSender;
  private readonly tools: ToolDefinition<ZodRawShape>[];
  private readonly functionDefs: FunctionDefinition[];
  private readonly contextInjector: ContextInjector | null;
  private readonly autoVerifier: AutoVerifier | null;

  constructor(
    provider: AIProvider,
    sender: CommandSender,
    tools: ToolDefinition<ZodRawShape>[],
    contextInjector?: ContextInjector | null,
    autoVerifier?: AutoVerifier | null,
  ) {
    this.provider = provider;
    this.sender = sender;
    this.tools = tools;
    this.functionDefs = getFunctionDefinitions(tools);
    this.contextInjector = contextInjector ?? null;
    this.autoVerifier = autoVerifier ?? null;
  }

  /**
   * Run the agent loop, yielding SSE events for the Chat UI.
   */
  async *run(context: AgentContext): AsyncGenerator<AgentSSEEvent> {
    const messages: ChatMessage[] = this.buildInitialMessages(context);
    let turnCount = 0;
    let totalToolCalls = 0;
    let consecutiveFailures = 0;

    while (turnCount < MAX_AGENT_TURNS) {
      turnCount++;
      yield { event: 'turn_count', data: { current: turnCount, max: MAX_AGENT_TURNS } };

      // Call the LLM with streaming
      const stream = this.provider.chatCompletion({
        model: context.config.model,
        messages,
        tools: this.functionDefs.length > 0 ? this.functionDefs : undefined,
        temperature: context.config.temperature,
        maxTokens: context.config.maxTokens,
      });

      // Accumulate the assistant's response
      let assistantText = '';
      const pendingToolCalls = new Map<string, { id: string; name: string; arguments: string }>();
      let finishReason: 'stop' | 'tool_calls' | 'length' = 'stop';

      // Process the stream
      for await (const chunk of stream) {
        switch (chunk.type) {
          case 'text_delta':
            assistantText += chunk.content;
            yield { event: 'token', data: { content: chunk.content } };
            break;

          case 'thinking_delta':
            yield { event: 'thinking', data: { content: chunk.content, done: false } };
            break;

          case 'thinking_done':
            yield { event: 'thinking', data: { content: '', done: true } };
            break;

          case 'tool_call': {
            const tc = { id: chunk.id, name: chunk.name, arguments: chunk.arguments };
            pendingToolCalls.set(chunk.id, tc);
            break;
          }

          case 'tool_call_delta': {
            const existing = pendingToolCalls.get(chunk.id);
            if (existing) {
              existing.arguments += chunk.arguments;
            }
            break;
          }

          case 'finish':
            finishReason = chunk.reason;
            break;
        }
      }

      // Build the assistant message
      const assistantMessage: ChatMessage = {
        role: 'assistant',
        content: assistantText,
      };

      if (pendingToolCalls.size > 0) {
        assistantMessage.tool_calls = Array.from(pendingToolCalls.values()).map((tc) => ({
          id: tc.id,
          type: 'function' as const,
          function: { name: tc.name, arguments: tc.arguments },
        }));
      }

      messages.push(assistantMessage);

      // If LLM decided to call tools
      if (finishReason === 'tool_calls' && pendingToolCalls.size > 0) {
        const toolCallsList = Array.from(pendingToolCalls.values());

        // Enforce per-turn tool call limit
        const toExecute = toolCallsList.slice(0, MAX_TOOL_CALLS_PER_TURN);

        for (const tc of toExecute) {
          const toolCallInfo: ToolCallInfo = {
            id: tc.id,
            type: 'function',
            function: { name: tc.name, arguments: tc.arguments },
          };

          // Yield tool_start event
          let parsedArgs: unknown;
          try {
            parsedArgs = JSON.parse(tc.arguments);
          } catch {
            parsedArgs = tc.arguments;
          }
          yield {
            event: 'tool_start',
            data: { id: tc.id, name: tc.name, arguments: parsedArgs },
          };

          // Execute the tool
          const startTime = Date.now();
          const result = await executeToolCall(this.sender, toolCallInfo, this.tools);
          const duration = Date.now() - startTime;
          totalToolCalls++;

          const resultText = toolResultToText(result);
          const isSuccess = !result.isError;

          // Track consecutive failures
          if (isSuccess) {
            consecutiveFailures = 0;
          } else {
            consecutiveFailures++;
          }

          // Yield tool_result event
          yield {
            event: 'tool_result',
            data: {
              id: tc.id,
              success: isSuccess,
              summary: resultText.length > 200 ? resultText.substring(0, 200) + '...' : resultText,
              duration,
            },
          };

          // Add tool result to messages for the next LLM turn
          messages.push({
            role: 'tool',
            content: resultText,
            tool_call_id: tc.id,
          });

          // Phase 2: Auto-verify visual modifications
          if (isSuccess && this.autoVerifier?.isVisualModification(tc.name)) {
            try {
              const verifyResult = await this.autoVerifier.verify(this.sender, tc.name, parsedArgs);

              // Yield verification SSE events for the UI
              for (const verifyEvent of this.autoVerifier.generateEvents(verifyResult)) {
                yield verifyEvent;
              }

              // Feed verification results back to LLM for self-correction
              const verifyText = this.autoVerifier.formatForLLM(verifyResult);
              if (verifyText) {
                messages.push({
                  role: 'tool',
                  content: verifyText,
                  tool_call_id: tc.id,
                });
              }
            } catch {
              // Verification failure is non-fatal — don't break the loop
            }
          }

          // Check consecutive failure guardrail
          if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
            yield {
              event: 'error',
              data: {
                code: 'MAX_FAILURES',
                message: `Stopped after ${MAX_CONSECUTIVE_FAILURES} consecutive tool call failures.`,
              },
            };
            yield {
              event: 'done',
              data: { conversationId: context.conversationId, turns: turnCount, toolCalls: totalToolCalls },
            };
            return;
          }
        }

        // Continue the loop — LLM needs to process tool results
        continue;
      }

      // LLM finished without tool calls (or length-limited) — we're done
      if (finishReason === 'length') {
        yield {
          event: 'error',
          data: { code: 'MAX_TOKENS', message: 'Response was cut off due to token limit.' },
        };
      }

      yield {
        event: 'done',
        data: { conversationId: context.conversationId, turns: turnCount, toolCalls: totalToolCalls },
      };
      return;
    }

    // Exhausted max turns
    yield {
      event: 'error',
      data: {
        code: 'MAX_TURNS',
        message: `Reached maximum of ${MAX_AGENT_TURNS} reasoning cycles.`,
      },
    };
    yield {
      event: 'done',
      data: { conversationId: context.conversationId, turns: turnCount, toolCalls: totalToolCalls },
    };
  }

  /**
   * Build the initial messages array for the LLM.
   */
  private buildInitialMessages(context: AgentContext): ChatMessage[] {
    const messages: ChatMessage[] = [];

    // System prompt with agent instructions
    let systemContent = AGENT_INSTRUCTIONS;

    // Inject memory if available
    if (context.memories?.length) {
      const memorySection = context.memories
        .map((m) => `- [${m.category}] ${m.content}`)
        .join('\n');
      systemContent += `\n\n## User Preferences (from memory)\n${memorySection}`;
    }

    // Inject editor state if available (Phase 2: use ContextInjector formatting)
    if (context.editorState && this.contextInjector) {
      const editorContext = context.editorState as import('./context-injector.js').EditorContext;
      systemContent += `\n\n${this.contextInjector.formatContextForPrompt(editorContext)}`;
    } else if (context.editorState) {
      // Fallback: raw JSON injection
      systemContent += `\n\n## Current Editor State\n\`\`\`json\n${JSON.stringify(context.editorState, null, 2)}\n\`\`\``;
    }

    messages.push({ role: 'system', content: systemContent });

    // Add conversation history
    for (const msg of context.messages) {
      messages.push(msg);
    }

    return messages;
  }
}
