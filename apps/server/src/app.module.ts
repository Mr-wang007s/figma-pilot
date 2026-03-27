import { Module } from '@nestjs/common';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { HealthModule } from './health/health.module.js';
import { TokenModule } from './token/token.module.js';
import { RelayModule } from './relay/relay.module.js';
import { BridgeModule } from './bridge/bridge.module.js';
import { McpModule } from './mcp/mcp.module.js';
import { AgentModule } from './agent/agent.module.js';

const __dirname = join(fileURLToPath(import.meta.url), '..');

@Module({
  imports: [
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'public'),
      exclude: ['/api/{path}', '/mcp/{path}', '/ws/{path}', '/health'],
    }),
    HealthModule,
    TokenModule,
    RelayModule,
    BridgeModule,
    McpModule,
    AgentModule,
  ],
})
export class AppModule {}
