import { Controller, Get, Req, HttpException, HttpStatus } from '@nestjs/common';
import type { Request } from 'express';
import { TokenService } from './token.service.js';

@Controller('api')
export class TokenController {
  constructor(private readonly tokenService: TokenService) {}

  /**
   * GET /api/verify — Verify an API key is valid.
   * Pass the key via query param ?key=xxx
   */
  @Get('verify')
  verifyKey(@Req() req: Request) {
    const key = extractApiKey(req);
    if (!key) {
      throw new HttpException('Missing API key (use ?key=)', HttpStatus.UNAUTHORIZED);
    }
    if (!this.tokenService.validateToken(key)) {
      throw new HttpException('Invalid API key', HttpStatus.UNAUTHORIZED);
    }
    return { valid: true };
  }
}

/** Extract API key from query param ?key=xxx */
export function extractApiKey(req: Request): string | null {
  const queryKey = req.query?.key;
  if (typeof queryKey === 'string' && queryKey.trim()) {
    return queryKey.trim();
  }
  return null;
}
