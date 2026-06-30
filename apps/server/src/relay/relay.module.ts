import { Module } from '@nestjs/common';
import { RelayGateway } from './relay.gateway.js';
import { ChannelService } from './channel.service.js';
import { TokenModule } from '../token/token.module.js';

@Module({
  imports: [TokenModule],
  providers: [RelayGateway, ChannelService],
  exports: [RelayGateway, ChannelService],
})
export class RelayModule {}
