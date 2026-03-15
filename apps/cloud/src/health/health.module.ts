import { Module } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import { TokenModule } from '../token/token.module.js';
import { RelayModule } from '../relay/relay.module.js';

@Module({
  imports: [TokenModule, RelayModule],
  controllers: [HealthController],
})
export class HealthModule {}
