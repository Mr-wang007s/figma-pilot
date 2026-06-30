import {
  Controller,
  Post,
  Get,
  Delete,
  Req,
  Res,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { TokenService } from '../token/token.service.js';
import { McpService } from './mcp.service.js';
import { ChannelService } from '../relay/channel.service.js';
import { extractApiKey } from '../token/token.controller.js';

@Controller('mcp')
export class McpController {
  constructor(
    private readonly tokenService: TokenService,
    private readonly mcpService: McpService,
    private readonly channelService: ChannelService,
  ) {}

  private authenticate(req: Request): string {
    const apiKey = extractApiKey(req);
    if (!apiKey || !this.tokenService.validateToken(apiKey)) {
      throw new HttpException('Invalid or missing API key', HttpStatus.UNAUTHORIZED);
    }
    return apiKey;
  }

  @Post()
  async handlePost(
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const apiKey = this.authenticate(req);

    if (!this.channelService.hasPlugin(apiKey)) {
      throw new HttpException(
        'No Figma plugin connected. Please open the Figma Plugin first.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    try {
      const sessionId = req.headers['mcp-session-id'] as string | undefined;
      const { transport } = await this.mcpService.getOrCreateTransport(apiKey, sessionId);

      await transport.handleRequest(req, res);

      const respSessionId = res.getHeader('mcp-session-id') as string | undefined;
      if (respSessionId) {
        this.mcpService.storeTransport(apiKey, respSessionId, transport);
      }
    } catch (error) {
      if (!res.headersSent) {
        const message = error instanceof Error ? error.message : 'Internal server error';
        res.status(500).json({ error: message });
      }
    }
  }

  @Get()
  async handleGet(
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const apiKey = this.authenticate(req);

    try {
      const sessionId = req.headers['mcp-session-id'] as string | undefined;
      const { transport } = await this.mcpService.getOrCreateTransport(apiKey, sessionId);
      await transport.handleRequest(req, res);
    } catch (error) {
      if (!res.headersSent) {
        const message = error instanceof Error ? error.message : 'Internal server error';
        res.status(500).json({ error: message });
      }
    }
  }

  @Delete()
  async handleDelete(
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const apiKey = this.authenticate(req);

    try {
      const sessionId = req.headers['mcp-session-id'] as string | undefined;
      if (sessionId) {
        const { transport } = await this.mcpService.getOrCreateTransport(apiKey, sessionId);
        await transport.handleRequest(req, res);
      } else {
        this.mcpService.closeAllSessions(apiKey);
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
