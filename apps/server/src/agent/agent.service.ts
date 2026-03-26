import { Injectable, Inject, Logger, OnModuleInit } from '@nestjs/common';
import { nanoid } from 'nanoid';
import { join } from 'node:path';
import type { ZodRawShape } from 'zod';
import { getTools, SkillRegistry } from '@vibe-design/mcp-server';
import type { ToolDefinition, ActivatedSkill } from '@vibe-design/mcp-server';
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
export class AgentService implements OnModuleInit {
  private readonly logger = new Logger(AgentService.name);
  private readonly tools: ToolDefinition<ZodRawShape>[];
  readonly skillRegistry = new SkillRegistry();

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

  onModuleInit() {
    const skillsDir = join(process.cwd(), 'skills');
    this.skillRegistry.loadFromDirectory(skillsDir);
    this.logger.log(`Loaded ${this.skillRegistry.size} skill(s) from ${skillsDir}`);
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
    this.logger.log(`[Turn] ── START ── token=${token.substring(0, 8)}... msg="${userMessage.substring(0, 50)}..."`);

    // Resolve or create conversation
    const convId = conversationId ?? nanoid();
    let conversation = this.conversations.get(convId);

    if (!conversation) {
      this.logger.log(`[Turn] Creating new conversation: ${convId.substring(0, 8)}...`);
      conversation = {
        id: convId,
        token,
        messages: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      this.conversations.set(convId, conversation);
    } else {
      this.logger.log(`[Turn] Resuming conversation: ${convId.substring(0, 8)}... (${conversation.messages.length} existing messages)`);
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

    this.logger.log(`[Turn] Config: provider=${fullConfig.provider} model=${fullConfig.model} baseUrl=${fullConfig.baseUrl?.substring(0, 30)}... hasApiKey=${!!fullConfig.apiKey}`);

    if (!fullConfig.apiKey) {
      this.logger.error('[Turn] No API key available');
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
    this.logger.log(`[Turn] Provider created: ${fullConfig.provider}. Sender created for token.`);

    // Parse /command for explicit skill activation
    let actualMessage = userMessage;
    let activatedSkill: ActivatedSkill | undefined;

    const commandMatch = userMessage.match(/^\/([a-zA-Z][a-zA-Z0-9-]*)\s*([\s\S]*)$/);
    if (commandMatch) {
      const skillId = commandMatch[1];
      const remainder = commandMatch[2].trim();
      const skill = this.skillRegistry.get(skillId);
      if (skill) {
        this.logger.log(`[Turn] Explicit skill activation: /${skillId}`);
        try {
          activatedSkill = await this.skillRegistry.activate(skillId, sender);
          actualMessage = remainder || userMessage;
        } catch (error) {
          const msg = error instanceof Error ? error.message : String(error);
          this.logger.warn(`[Turn] Skill activation failed: ${msg}`);
        }
      }
    }

    // Phase 2: Gather editor context before starting the agent loop
    this.logger.log('[Turn] ── Context gathering START ──');
    yield {
      event: 'context_loading',
      data: { message: 'Gathering editor state…' },
    };

    let editorState: unknown;
    const contextStartTime = Date.now();
    const editorContext = await this.contextInjector.buildContext(sender);
    const contextDuration = Date.now() - contextStartTime;

    if (editorContext) {
      this.logger.log(`[Turn] Context gathered OK in ${contextDuration}ms. editorState keys=${Object.keys(editorContext.editorState).join(',')}`);
      editorState = editorContext;
      yield {
        event: 'context_update',
        data: {
          editorState: editorContext.editorState,
          selection: editorContext.selection,
        },
      };
    } else {
      this.logger.warn(`[Turn] Context gathering returned null in ${contextDuration}ms (plugin might be disconnected)`);
    }

    // Build agent context
    const context: AgentContext = {
      token,
      conversationId: convId,
      messages: [...conversation.messages],
      config: fullConfig,
      editorState,
      activatedSkill,
    };

    this.logger.log(`[Turn] ── Agent Loop START ── messages=${context.messages.length} hasEditorState=${!!editorState} hasSkill=${!!activatedSkill}`);

    // Run the agent loop (pass autoVerifier and sender for post-tool verification)
    const loop = new AgentLoop(provider, sender, this.tools, this.contextInjector, this.autoVerifier, this.skillRegistry);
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
      this.logger.error(`[Turn] Agent loop error: ${message}`);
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

    this.logger.log(`[Turn] ── END ── conv=${convId.substring(0, 8)}... responseLen=${assistantResponse.length}`);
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
