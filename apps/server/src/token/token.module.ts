import { Module } from '@nestjs/common';
import { TokenService } from './token.service.js';
import { TokenStore } from './token.store.js';
import { TokenController } from './token.controller.js';

@Module({
  controllers: [TokenController],
  providers: [TokenStore, TokenService],
  exports: [TokenService],
})
export class TokenModule {}
