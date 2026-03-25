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
} from '@nestjs/common';
import type { Response } from 'express';
import type { AgentChatRequest, AgentSSEEvent } from '@vibe-design/shared';
import { SSE_KEEPALIVE_INTERVAL } from '@vibe-design/shared';
import { TokenService } from '../token/token.service.js';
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
  constructor(
    @Inject(TokenService) private readonly tokenService: TokenService,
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
    // Validate token
    if (!this.tokenService.validateToken(token)) {
      throw new HttpException('Invalid token', HttpStatus.UNAUTHORIZED);
    }

    if (!body.message?.trim()) {
      throw new HttpException('Message is required', HttpStatus.BAD_REQUEST);
    }

    // Set up SSE response headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // Disable nginx buffering
    res.flushHeaders();

    // Keep-alive interval to prevent proxy/firewall timeouts
    const keepAlive = setInterval(() => {
      if (!res.writableEnded) {
        res.write(':keepalive\n\n');
      }
    }, SSE_KEEPALIVE_INTERVAL);

    try {
      // Stream agent events as SSE
      const eventStream = this.agentService.executeTurn(
        token,
        body.message,
        body.conversationId,
        body.config,
      );

      for await (const event of eventStream) {
        if (res.writableEnded) break;
        this.writeSSEEvent(res, event);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Internal server error';
      if (!res.writableEnded) {
        this.writeSSEEvent(res, {
          event: 'error',
          data: { code: 'INTERNAL_ERROR', message },
        });
      }
    } finally {
      clearInterval(keepAlive);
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
