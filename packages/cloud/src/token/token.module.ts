import { Module } from '@nestjs/common';
import { TokenService } from './token.service.js';
import { TokenController } from './token.controller.js';

@Module({
  providers: [TokenService],
  controllers: [TokenController],
  exports: [TokenService],
})
export class TokenModule {}
