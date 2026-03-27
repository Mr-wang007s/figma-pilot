import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module.js';
import { TokenModule } from './token/token.module.js';
import { RelayModule } from './relay/relay.module.js';
import { BridgeModule } from './bridge/bridge.module.js';
import { McpModule } from './mcp/mcp.module.js';
import { AgentModule } from './agent/agent.module.js';

@Module({
  imports: [
    HealthModule,
    TokenModule,
    RelayModule,
    BridgeModule,
    McpModule,
    AgentModule,
  ],
})
export class AppModule {}
