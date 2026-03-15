import { Controller, Post, Get, Delete, Param, HttpException, HttpStatus } from '@nestjs/common';
import { TokenService } from './token.service.js';

@Controller('api/token')
export class TokenController {
  constructor(private readonly tokenService: TokenService) {}

  @Post()
  createToken() {
    const info = this.tokenService.generateToken();
    return {
      token: info.token,
      createdAt: info.createdAt,
    };
  }

  @Get(':token')
  getToken(@Param('token') token: string) {
    const info = this.tokenService.getTokenInfo(token);
    if (!info) {
      throw new HttpException('Token not found', HttpStatus.NOT_FOUND);
    }
    return {
      token: info.token,
      createdAt: info.createdAt,
      lastSeenAt: info.lastSeenAt,
      valid: true,
    };
  }

  @Delete(':token')
  revokeToken(@Param('token') token: string) {
    const deleted = this.tokenService.revokeToken(token);
    if (!deleted) {
      throw new HttpException('Token not found', HttpStatus.NOT_FOUND);
    }
    return { revoked: true };
  }
}
