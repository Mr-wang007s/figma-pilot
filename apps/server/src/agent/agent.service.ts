import { Injectable, Inject, Logger } from '@nestjs/common';
import { nanoid } from 'nanoid';
import type { ZodRawShape } from 'zod';
import { getTools } from '@vibe-design/mcp-server';
import type { ToolDefinition } from '@vibe-design/mcp-server';
import type { AgentSSEEvent, AgentConfig, AgentContext, ChatMessage } from '@vibe-design/shared';
import { DEFAULT_MODEL, DEFAULT_PROVIDER, DEFAULT_TEMPERATURE, DEFAULT_MAX_TOKENS, DEFAULT_BASE_URL } from '@vibe-design/shared';
import { TokenService } from '../token/token.service.js';
import { BridgeService } from '../bridge/bridge.service.js';
import { AIProviderFactory } from './providers/provider.factory.js';
import { ContextInjector } from './context-injector.js';
import { AutoVerifier } from './auto-verifier.js';
import { AgentLoop } from './agent-loop.js';

/**
 * AgentService — NestJS service orchestrating the Agent lifecycle.
 *
 * Responsibilities:
 * - Validate token
 * - Build AgentContext (messages, config, editor state)
 * - Create CommandSender (reuses BridgeService)
 * - Instantiate and run AgentLoop
 * - Save conversation history (Phase 3 — ConversationStore)
 *
 * In Phase 1 (MVP), conversation history is in-memory only.
 */
@Injectable()
export class AgentService {
  private readonly logger = new Logger(AgentService.name);
  private readonly tools: ToolDefinition<ZodRawShape>[];

  /**
   * In-memory conversation store (Phase 1 MVP).
   * Will be replaced by SQLite ConversationStore in Phase 3.
   */
  private readonly conversations = new Map<string, {
    id: string;
    token: string;
    messages: ChatMessage[];
    createdAt: number;
    updatedAt: number;
  }>();

  constructor(
    @Inject(TokenService) readonly tokenService: TokenService,
    @Inject(BridgeService) private readonly bridgeService: BridgeService,
    @Inject(AIProviderFactory) private readonly providerFactory: AIProviderFactory,
    @Inject(ContextInjector) private readonly contextInjector: ContextInjector,
    @Inject(AutoVerifier) private readonly autoVerifier: AutoVerifier,
  ) {
    this.tools = getTools();

    if (!process.env.BUILTIN_API_KEY) {
      this.logger.warn('BUILTIN_API_KEY is not set. Clients must provide apiKey in config.');
    }
  }

  /**
   * Execute a single conversation turn.
   *
   * Returns an AsyncGenerator of AgentSSEEvent that the Controller
   * streams to the client as SSE events.
   */
  async *executeTurn(
    token: string,
    userMessage: string,
    conversationId?: string,
    config?: Partial<AgentConfig>,
  ): AsyncGenerator<AgentSSEEvent> {
    // Resolve or create conversation
    const convId = conversationId ?? nanoid();
    let conversation = this.conversations.get(convId);

    if (!conversation) {
      conversation = {
        id: convId,
        token,
        messages: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      this.conversations.set(convId, conversation);
    }

    // Add user message
    const userMsg: ChatMessage = { role: 'user', content: userMessage };
    conversation.messages.push(userMsg);
    conversation.updatedAt = Date.now();

    // Build complete config with defaults
    const fullConfig: AgentConfig = {
      provider: config?.provider ?? DEFAULT_PROVIDER,
      apiKey: config?.apiKey || process.env.BUILTIN_API_KEY || '',
      model: config?.model ?? DEFAULT_MODEL,
      baseUrl: config?.baseUrl ?? DEFAULT_BASE_URL,
      temperature: config?.temperature ?? DEFAULT_TEMPERATURE,
      maxTokens: config?.maxTokens ?? DEFAULT_MAX_TOKENS,
    };

    if (!fullConfig.apiKey) {
      yield {
        event: 'error',
        data: { code: 'NO_API_KEY', message: 'API key is required. Please set BUILTIN_API_KEY environment variable or pass apiKey in config.' },
      };
      yield {
        event: 'done',
        data: { conversationId: convId, turns: 0, toolCalls: 0 },
      };
      return;
    }

    // Create provider and sender
    const provider = this.providerFactory.create(fullConfig);
    const sender = this.bridgeService.createSenderForToken(token);

    // Phase 2: Gather editor context before starting the agent loop
    yield {
      event: 'context_loading',
      data: { message: 'Gathering editor state…' },
    };

    let editorState: unknown;
    const editorContext = await this.contextInjector.buildContext(sender);
    if (editorContext) {
      editorState = editorContext;
      yield {
        event: 'context_update',
        data: {
          editorState: editorContext.editorState,
          selection: editorContext.selection,
        },
      };
    }

    // Build agent context
    const context: AgentContext = {
      token,
      conversationId: convId,
      messages: [...conversation.messages],
      config: fullConfig,
      editorState,
    };

    this.logger.log(`Starting agent turn for token=${token.substring(0, 8)}... conv=${convId.substring(0, 8)}...`);

    // Run the agent loop (pass autoVerifier and sender for post-tool verification)
    const loop = new AgentLoop(provider, sender, this.tools, this.contextInjector, this.autoVerifier);
    let assistantResponse = '';

    try {
      for await (const event of loop.run(context)) {
        // Capture assistant text for history
        if (event.event === 'token') {
          assistantResponse += event.data.content;
        }

        yield event;
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(`Agent loop error: ${message}`);
      yield {
        event: 'error',
        data: { code: 'AGENT_ERROR', message },
      };
      yield {
        event: 'done',
        data: { conversationId: convId, turns: 0, toolCalls: 0 },
      };
    }

    // Save assistant response to conversation history
    if (assistantResponse) {
      conversation.messages.push({
        role: 'assistant',
        content: assistantResponse,
      });
      conversation.updatedAt = Date.now();
    }
  }

  /**
   * List all conversations for a token (Phase 1 — in-memory).
   */
  listConversations(token: string) {
    const result: Array<{ id: string; createdAt: number; updatedAt: number; messageCount: number }> = [];
    for (const conv of this.conversations.values()) {
      if (conv.token === token) {
        result.push({
          id: conv.id,
          createdAt: conv.createdAt,
          updatedAt: conv.updatedAt,
          messageCount: conv.messages.length,
        });
      }
    }
    return result.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  /**
   * Delete a conversation (Phase 1 — in-memory).
   */
  deleteConversation(token: string, conversationId: string): boolean {
    const conv = this.conversations.get(conversationId);
    if (!conv || conv.token !== token) return false;
    this.conversations.delete(conversationId);
    return true;
  }
}
