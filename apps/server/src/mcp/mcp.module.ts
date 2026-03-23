import { Module } from '@nestjs/common';
import { McpController } from './mcp.controller.js';
import { McpService } from './mcp.service.js';
import { TokenModule } from '../token/token.module.js';
import { BridgeModule } from '../bridge/bridge.module.js';
import { RelayModule } from '../relay/relay.module.js';

@Module({
  imports: [TokenModule, BridgeModule, RelayModule],
  controllers: [McpController],
  providers: [McpService],
})
export class McpModule {}
