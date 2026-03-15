import { Module } from '@nestjs/common';
import { BridgeService } from './bridge.service.js';
import { RelayModule } from '../relay/relay.module.js';

@Module({
  imports: [RelayModule],
  providers: [BridgeService],
  exports: [BridgeService],
})
export class BridgeModule {}
