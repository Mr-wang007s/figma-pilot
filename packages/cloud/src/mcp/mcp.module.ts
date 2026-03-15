import { Module } from '@nestjs/common';
import { McpService } from './mcp.service.js';
import { McpController } from './mcp.controller.js';
import { TokenModule } from '../token/token.module.js';
import { BridgeModule } from '../bridge/bridge.module.js';
import { RelayModule } from '../relay/relay.module.js';

@Module({
  imports: [TokenModule, BridgeModule, RelayModule],
  providers: [McpService],
  controllers: [McpController],
})
export class McpModule {}
