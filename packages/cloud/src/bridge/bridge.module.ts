import { Module, forwardRef } from '@nestjs/common';
import { BridgeService } from './bridge.service.js';
import { RelayModule } from '../relay/relay.module.js';

@Module({
  imports: [forwardRef(() => RelayModule)],
  providers: [BridgeService],
  exports: [BridgeService],
})
export class BridgeModule {}
