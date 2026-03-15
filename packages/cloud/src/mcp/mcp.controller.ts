import {
  Controller,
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
    private readonly tokenService: TokenService,
    private readonly mcpService: McpService,
    private readonly channelService: ChannelService,
  ) {}

  @Post(':token')
  async handlePost(
    @Param('token') token: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    // Validate token
    if (!this.tokenService.validateToken(token)) {
      throw new HttpException('Invalid token', HttpStatus.UNAUTHORIZED);
    }

    // Check if Plugin is connected
    if (!this.channelService.hasPlugin(token)) {
      throw new HttpException(
        'No Figma plugin connected for this token. Please open the Figma Plugin first.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    try {
      // Get session ID from request header
      const sessionId = req.headers['mcp-session-id'] as string | undefined;
      const { transport } = await this.mcpService.getOrCreateTransport(token, sessionId);

      // Delegate to StreamableHTTPServerTransport
      await transport.handleRequest(req, res);

      // Store transport by session ID after first request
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

  @Get(':token')
  async handleGet(
    @Param('token') token: string,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    // Validate token
    if (!this.tokenService.validateToken(token)) {
      throw new HttpException('Invalid token', HttpStatus.UNAUTHORIZED);
    }

    try {
      const sessionId = req.headers['mcp-session-id'] as string | undefined;
      const { transport } = await this.mcpService.getOrCreateTransport(token, sessionId);
      await transport.handleRequest(req, res);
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
    // Validate token
    if (!this.tokenService.validateToken(token)) {
      throw new HttpException('Invalid token', HttpStatus.UNAUTHORIZED);
    }

    try {
      const sessionId = req.headers['mcp-session-id'] as string | undefined;
      if (sessionId) {
        const { transport } = await this.mcpService.getOrCreateTransport(token, sessionId);
        await transport.handleRequest(req, res);
      } else {
        // Close all sessions for this token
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
