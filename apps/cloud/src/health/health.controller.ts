import { Controller, Get } from '@nestjs/common';
import { VERSION } from '@vibe-design/shared';
import { TokenService } from '../token/token.service.js';
import { ChannelService } from '../relay/channel.service.js';

@Controller('health')
export class HealthController {
  private readonly startTime = Date.now();

  constructor(
    private readonly tokenService: TokenService,
    private readonly channelService: ChannelService,
  ) {}

  @Get()
  getHealth() {
    return {
      status: 'ok',
      version: VERSION,
      uptime: Math.floor((Date.now() - this.startTime) / 1000),
      activeTokens: this.tokenService.getActiveCount(),
      activeConnections: this.channelService.getActiveConnectionCount(),
    };
  }
}
