import {
  Controller,
  Inject,
  Post,
  Get,
  Delete,
  Param,
  Body,
  Res,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import type { AgentChatRequest, AgentSSEEvent } from '@vibe-design/shared';
import { SSE_KEEPALIVE_INTERVAL } from '@vibe-design/shared';
import { TokenService } from '../token/token.service.js';
import { ChannelService } from '../relay/channel.service.js';
import { AgentService } from './agent.service.js';

/**
 * AgentController — HTTP endpoints for the AI Design Agent.
 *
 * POST /api/agent/:token/chat     → SSE stream (agent turn execution)
 * GET  /api/agent/:token/conversations → list conversations
 * DELETE /api/agent/:token/conversations/:id → delete a conversation
 */
@Controller('api/agent')
export class AgentController {
  private readonly logger = new Logger('AgentController');

  constructor(
    @Inject(TokenService) private readonly tokenService: TokenService,
    @Inject(ChannelService) private readonly channelService: ChannelService,
    @Inject(AgentService) private readonly agentService: AgentService,
  ) {}

  /**
   * POST /api/agent/:token/chat
   *
   * Accepts a user message and streams back Agent SSE events.
   * The response is a standard SSE stream (Content-Type: text/event-stream).
   */
  @Post(':token/chat')
  async chat(
    @Param('token') token: string,
    @Body() body: AgentChatRequest,
    @Res() res: Response,
  ) {
    this.logger.log(`[Chat] Received request: token=${token.substring(0, 8)}... message="${body.message?.substring(0, 50)}..." convId=${body.conversationId ?? '(new)'}`);

    // Validate token
    if (!this.tokenService.validateToken(token)) {
      this.logger.warn(`[Chat] Invalid token: ${token.substring(0, 8)}...`);
      throw new HttpException('Invalid token', HttpStatus.UNAUTHORIZED);
    }

    if (!body.message?.trim()) {
      this.logger.warn('[Chat] Empty message');
      throw new HttpException('Message is required', HttpStatus.BAD_REQUEST);
    }

    // Check plugin connection — wait briefly for WS auto-connect to complete
    let hasPlugin = this.channelService.hasPlugin(token);
    if (!hasPlugin) {
      // Plugin UI auto-connects WS on load, but token fetch takes time.
      // Wait up to 5 seconds with 500ms polling before giving up.
      this.logger.log(`[Chat] Plugin not connected yet, waiting up to 5s for auto-connect...`);
      for (let i = 0; i < 10 && !hasPlugin; i++) {
        await new Promise((r) => setTimeout(r, 500));
        hasPlugin = this.channelService.hasPlugin(token);
      }
    }
    this.logger.log(`[Chat] Plugin connected: ${hasPlugin}`);

    // Set up SSE response headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering
    res.flushHeaders();
    this.logger.log('[Chat] SSE headers flushed, starting event stream');

    // If still no plugin after waiting, return error via SSE
    if (!hasPlugin) {
      this.logger.warn(`[Chat] No Figma plugin connected for token=${token.substring(0, 8)}... after waiting, returning SSE error`);
      this.writeSSEEvent(res, {
        event: 'error',
        data: { code: 'PLUGIN_DISCONNECTED', message: 'No Figma plugin connected. Please open the Figma Plugin and connect first.' },
      });
      this.writeSSEEvent(res, {
        event: 'done',
        data: { conversationId: '', turns: 0, toolCalls: 0 },
      });
      res.end();
      return;
    }

    // Keep-alive interval to prevent proxy/firewall timeouts
    const keepAlive = setInterval(() => {
      if (!res.writableEnded) {
        res.write(':keepalive\n\n');
      }
    }, SSE_KEEPALIVE_INTERVAL);

    let eventCount = 0;
    try {
      // Stream agent events as SSE
      const eventStream = this.agentService.executeTurn(
        token,
        body.message,
        body.conversationId,
        body.config,
      );

      for await (const event of eventStream) {
        if (res.writableEnded) {
          this.logger.warn(`[Chat] Response already ended at event #${eventCount}, stopping`);
          break;
        }
        eventCount++;
        this.logger.log(`[Chat] SSE event #${eventCount}: ${event.event} ${event.event === 'token' ? `(${(event.data as { content: string }).content.length} chars)` : JSON.stringify(event.data).substring(0, 100)}`);
        this.writeSSEEvent(res, event);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Internal server error';
      this.logger.error(`[Chat] Stream error: ${message}`);
      if (!res.writableEnded) {
        this.writeSSEEvent(res, {
          event: 'error',
          data: { code: 'INTERNAL_ERROR', message },
        });
      }
    } finally {
      clearInterval(keepAlive);
      this.logger.log(`[Chat] Stream finished. Total events: ${eventCount}`);
      if (!res.writableEnded) {
        res.end();
      }
    }
  }

  /**
   * GET /api/agent/:token/conversations
   *
   * List all conversations for a token.
   */
  @Get(':token/conversations')
  listConversations(@Param('token') token: string) {
    if (!this.tokenService.validateToken(token)) {
      throw new HttpException('Invalid token', HttpStatus.UNAUTHORIZED);
    }

    return this.agentService.listConversations(token);
  }

  /**
   * DELETE /api/agent/:token/conversations/:id
   *
   * Delete a specific conversation.
   */
  @Delete(':token/conversations/:id')
  deleteConversation(
    @Param('token') token: string,
    @Param('id') conversationId: string,
  ) {
    if (!this.tokenService.validateToken(token)) {
      throw new HttpException('Invalid token', HttpStatus.UNAUTHORIZED);
    }

    const deleted = this.agentService.deleteConversation(token, conversationId);
    if (!deleted) {
      throw new HttpException('Conversation not found', HttpStatus.NOT_FOUND);
    }

    return { deleted: true };
  }

  // ── Private helpers ───────────────────────────────

  /**
   * Write a single SSE event to the response stream.
   * Format: event: <type>\ndata: <json>\n\n
   */
  private writeSSEEvent(res: Response, event: AgentSSEEvent): void {
    res.write(`event: ${event.event}\ndata: ${JSON.stringify(event.data)}\n\n`);
  }
}
