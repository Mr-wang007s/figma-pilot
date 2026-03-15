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

  /**
   * Generate a new token with `fp_` prefix + 12-char nanoid
   */
  generateToken(): TokenInfo {
    const token = `fp_${nanoid(12)}`;
    const now = Date.now();
    const info: TokenInfo = {
      token,
      createdAt: now,
      lastSeenAt: now,
    };
    this.tokens.set(token, info);
    return info;
  }

  /**
   * Validate that a token exists and is active
   */
  validateToken(token: string): boolean {
    return this.tokens.has(token);
  }

  /**
   * Get token info, or null if not found
   */
  getTokenInfo(token: string): TokenInfo | null {
    return this.tokens.get(token) ?? null;
  }

  /**
   * Update last-seen timestamp
   */
  refreshLastSeen(token: string): void {
    const info = this.tokens.get(token);
    if (info) {
      info.lastSeenAt = Date.now();
    }
  }

  /**
   * Revoke (delete) a token
   */
  revokeToken(token: string): boolean {
    return this.tokens.delete(token);
  }

  /**
   * Get the number of active tokens
   */
  getActiveCount(): number {
    return this.tokens.size;
  }
}
