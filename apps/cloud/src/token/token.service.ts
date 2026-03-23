import { Injectable } from '@nestjs/common';
import { nanoid } from 'nanoid';

export interface TokenInfo {
  token: string;
  createdAt: number;
  lastSeenAt: number;
}

@Injectable()
export class TokenService {
  private readonly tokens = new Map<string, TokenInfo>();

  generateToken(): TokenInfo {
    const token = `fp_${nanoid(12)}`;
    const now = Date.now();
    const info: TokenInfo = { token, createdAt: now, lastSeenAt: now };
    this.tokens.set(token, info);
    return info;
  }

  validateToken(token: string): boolean {
    return this.tokens.has(token);
  }

  getTokenInfo(token: string): TokenInfo | null {
    return this.tokens.get(token) ?? null;
  }

  refreshLastSeen(token: string): void {
    const info = this.tokens.get(token);
    if (info) {
      info.lastSeenAt = Date.now();
    }
  }

  revokeToken(token: string): boolean {
    return this.tokens.delete(token);
  }

  getActiveCount(): number {
    return this.tokens.size;
  }
}
