import { Controller, Inject, Post, Get, Delete, Param, Body, Query, HttpException, HttpStatus } from '@nestjs/common';
import { TokenService } from './token.service.js';

@Controller('api/token')
export class TokenController {
  constructor(@Inject(TokenService) private readonly tokenService: TokenService) {}

  /**
   * POST /api/token
   *
   * Two modes:
   * 1. { platform, userId }  → Generate a new HMAC-signed token (revokes old one for same user)
   * 2. { token }             → Re-register an existing token (server restart recovery)
   */
  @Post()
  createToken(@Body() body?: { platform?: string; userId?: string; token?: string }) {
    // Mode 2: Re-register an existing token (HMAC signature is verified)
    if (body?.token) {
      const info = this.tokenService.registerToken(body.token);
      if (!info) {
        throw new HttpException('Invalid or tampered token', HttpStatus.BAD_REQUEST);
      }
      return { token: info.token, createdAt: info.createdAt, reregistered: true };
    }

    // Mode 1: Generate a new token (requires platform + userId)
    if (body?.platform && body?.userId) {
      const info = this.tokenService.generateToken(body.platform, body.userId);
      return { token: info.token, createdAt: info.createdAt };
    }

    throw new HttpException(
      'Either { platform, userId } or { token } is required',
      HttpStatus.BAD_REQUEST,
    );
  }

  /**
   * GET /api/token/lookup?platform=xxx&userId=xxx
   * Find a user's active token by platform + userId.
   * Used when localStorage is cleared.
   * NOTE: This must be defined BEFORE :token to avoid NestJS treating "lookup" as a token param.
   */
  @Get('lookup')
  lookupToken(
    @Query('platform') platform?: string,
    @Query('userId') userId?: string,
  ) {
    if (!platform || !userId) {
      throw new HttpException('platform and userId are required', HttpStatus.BAD_REQUEST);
    }
    const info = this.tokenService.findByUser(platform, userId);
    if (!info) {
      throw new HttpException('No token found for this user', HttpStatus.NOT_FOUND);
    }
    return {
      token: info.token,
      platform: info.platform,
      userId: info.userId,
      createdAt: info.createdAt,
      lastSeenAt: info.lastSeenAt,
    };
  }

  /**
   * GET /api/token/:token
   * Validate and get info about a token.
   */
  @Get(':token')
  getToken(@Param('token') token: string) {
    const info = this.tokenService.getTokenInfo(token);
    if (!info) {
      throw new HttpException('Token not found', HttpStatus.NOT_FOUND);
    }
    return {
      token: info.token,
      platform: info.platform,
      userId: info.userId,
      createdAt: info.createdAt,
      lastSeenAt: info.lastSeenAt,
      valid: true,
    };
  }

  /**
   * DELETE /api/token/:token
   */
  @Delete(':token')
  revokeToken(@Param('token') token: string) {
    const deleted = this.tokenService.revokeToken(token);
    if (!deleted) {
      throw new HttpException('Token not found', HttpStatus.NOT_FOUND);
    }
    return { revoked: true };
  }
}
