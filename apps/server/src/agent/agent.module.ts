import { Module } from '@nestjs/common';
import { AgentController } from './agent.controller.js';
import { AgentService } from './agent.service.js';
import { AIProviderFactory } from './providers/provider.factory.js';
import { ContextInjector } from './context-injector.js';
import { AutoVerifier } from './auto-verifier.js';
import { TokenModule } from '../token/token.module.js';
import { BridgeModule } from '../bridge/bridge.module.js';
import { RelayModule } from '../relay/relay.module.js';

@Module({
  imports: [TokenModule, BridgeModule, RelayModule],
  controllers: [AgentController],
  providers: [AgentService, AIProviderFactory, ContextInjector, AutoVerifier],
})
export class AgentModule {}
