import {
  Controller,
  Inject,
  Post,
  Get,
  Delete,
  Param,
  Req,
  Res,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { TokenService } from '../token/token.service.js';
import { McpService } from './mcp.service.js';
import { ChannelService } from '../relay/channel.service.js';

@Controller('mcp')
export class McpController {
  constructor(
    @Inject(TokenService) private readonly tokenService: TokenService,
    @Inject(McpService) private readonly mcpService: McpService,
    @Inject(ChannelService) private readonly channelService: ChannelService,
  ) {}

  /**
   * POST /mcp/:token — handles both:
   *   - Streamable HTTP messages (new protocol, with mcp-session-id header)
   *   - Legacy SSE POST messages (old protocol, with ?sessionId query param)
   */
  @Post(':token')
  async handlePost(
    @Param('token') token: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    if (!this.tokenService.validateToken(token)) {
      throw new HttpException('Invalid token', HttpStatus.UNAUTHORIZED);
    }

    if (!this.channelService.hasPlugin(token)) {
      throw new HttpException(
        'No Figma plugin connected for this token. Please open the Figma Plugin first.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    try {
      // Check if this is a legacy SSE POST (has ?sessionId query param)
      const legacySessionId = req.query.sessionId as string | undefined;
      if (legacySessionId) {
        const transport = this.mcpService.getLegacyTransport(token, legacySessionId);
        if (!transport) {
          res.status(400).json({ error: 'Unknown or expired SSE session' });
          return;
        }
        // Pass req.body as parsedBody since NestJS already consumed the stream
        await transport.handlePostMessage(req, res, req.body);
        return;
      }

      // Streamable HTTP protocol
      const sessionId = req.headers['mcp-session-id'] as string | undefined;
      const { transport } = await this.mcpService.getOrCreateTransport(token, sessionId);

      await transport.handleRequest(req, res, req.body);

      const respSessionId = res.getHeader('mcp-session-id') as string | undefined;
      if (respSessionId) {
        this.mcpService.storeTransport(token, respSessionId, transport);
      }
    } catch (error) {
      if (!res.headersSent) {
        const message = error instanceof Error ? error.message : 'Internal server error';
        res.status(500).json({ error: message });
      }
    }
  }

  /**
   * GET /mcp/:token — handles both:
   *   - Legacy SSE connection (no mcp-session-id header → establish SSE stream)
   *   - Streamable HTTP GET (with mcp-session-id header → resume SSE stream)
   */
  @Get(':token')
  async handleGet(
    @Param('token') token: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    if (!this.tokenService.validateToken(token)) {
      throw new HttpException('Invalid token', HttpStatus.UNAUTHORIZED);
    }

    try {
      const mcpSessionId = req.headers['mcp-session-id'] as string | undefined;

      if (mcpSessionId) {
        // Streamable HTTP: resume existing SSE stream
        const { transport } = await this.mcpService.getOrCreateTransport(token, mcpSessionId);
        await transport.handleRequest(req, res);
        return;
      }

      // Legacy SSE: establish a new SSE connection
      const { transport, server } = await this.mcpService.createLegacyTransport(token, res);
      await server.connect(transport);

      console.log(`[MCP] Legacy SSE session established for token ${token.substring(0, 8)}...`);
    } catch (error) {
      if (!res.headersSent) {
        const message = error instanceof Error ? error.message : 'Internal server error';
        res.status(500).json({ error: message });
      }
    }
  }

  @Delete(':token')
  async handleDelete(
    @Param('token') token: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    if (!this.tokenService.validateToken(token)) {
      throw new HttpException('Invalid token', HttpStatus.UNAUTHORIZED);
    }

    try {
      const sessionId = req.headers['mcp-session-id'] as string | undefined;
      if (sessionId) {
        const { transport } = await this.mcpService.getOrCreateTransport(token, sessionId);
        await transport.handleRequest(req, res);
      } else {
        this.mcpService.closeAllSessions(token);
        res.status(200).json({ closed: true });
      }
    } catch (error) {
      if (!res.headersSent) {
        const message = error instanceof Error ? error.message : 'Internal server error';
        res.status(500).json({ error: message });
      }
    }
  }
}
