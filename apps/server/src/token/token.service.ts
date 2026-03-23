import { Injectable } from '@nestjs/common';
import { encodeToken, decodeToken, peekToken, isValidTokenFormat } from './token-codec.js';
import type { DecodedToken } from './token-codec.js';

/**
 * HMAC secret for token signing. In production, load from env variable.
 * Changing this secret will invalidate all existing tokens.
 */
const TOKEN_SECRET = process.env.TOKEN_SECRET || 'vibe-design-default-secret-change-in-production';

export interface TokenInfo {
  token: string;
  platform: string;
  userId: string;
  createdAt: number;
  lastSeenAt: number;
}

/**
 * Token Service — manages HMAC-signed opaque tokens.
 *
 * Token lifecycle:
 *   1. generateToken(platform, userId) → creates a new HMAC-signed token
 *   2. registerToken(existingToken)    → re-registers a token (server restart recovery)
 *   3. findByUser(platform, userId)    → recovers token when localStorage is cleared
 *   4. revokeByUser(platform, userId)  → removes old tokens when user regenerates
 *
 * The token is opaque (base64url + HMAC signature) so platform/userId/timestamp
 * are not visible in plaintext. Only the server can decode them.
 */
@Injectable()
export class TokenService {
  private readonly tokens = new Map<string, TokenInfo>();

  /**
   * Create a brand-new HMAC-signed token for a user.
   * Automatically revokes any previous token for the same platform + userId.
   */
  generateToken(platform: string, userId: string): TokenInfo {
    // Revoke old tokens for this user on the same platform
    this.revokeByUser(platform, userId);

    const now = Date.now();
    const token = encodeToken(platform, userId, TOKEN_SECRET, now);
    const info: TokenInfo = { token, platform, userId, createdAt: now, lastSeenAt: now };
    this.tokens.set(token, info);
    return info;
  }

  /**
   * Re-register an existing token (e.g. after server restart).
   * Verifies the HMAC signature to ensure the token is genuine.
   * Returns null if the token is invalid or tampered.
   */
  registerToken(existingToken: string): TokenInfo | null {
    // Verify HMAC signature — reject forged tokens
    const decoded = decodeToken(existingToken, TOKEN_SECRET);
    if (!decoded) return null;

    // If already registered, just refresh
    const existing = this.tokens.get(existingToken);
    if (existing) {
      existing.lastSeenAt = Date.now();
      return existing;
    }

    // Revoke old tokens for this user, then register
    this.revokeByUser(decoded.platform, decoded.userId);

    const now = Date.now();
    const info: TokenInfo = {
      token: existingToken,
      platform: decoded.platform,
      userId: decoded.userId,
      createdAt: decoded.createdAt,
      lastSeenAt: now,
    };
    this.tokens.set(existingToken, info);
    return info;
  }

  /**
   * Find a user's active token by platform + userId.
   * Used when the client's localStorage was cleared.
   */
  findByUser(platform: string, userId: string): TokenInfo | null {
    for (const info of this.tokens.values()) {
      if (info.platform === platform && info.userId === userId) {
        return info;
      }
    }
    return null;
  }

  /**
   * Revoke all tokens for a specific platform + userId.
   * Called automatically before generating a new token, ensuring
   * old tokens (with different timestamps) are cleaned up.
   */
  revokeByUser(platform: string, userId: string): number {
    let count = 0;
    for (const [token, info] of this.tokens.entries()) {
      if (info.platform === platform && info.userId === userId) {
        this.tokens.delete(token);
        count++;
      }
    }
    return count;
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

  /**
   * Decode a token and verify its HMAC signature.
   * Returns null if the token is invalid or tampered.
   * Exposed for controllers that need to peek at token metadata.
   */
  decode(token: string): DecodedToken | null {
    return decodeToken(token, TOKEN_SECRET);
  }

  /**
   * Peek at a token's payload WITHOUT verifying signature.
   * Only use for non-security-critical purposes (e.g. logging).
   */
  peek(token: string): DecodedToken | null {
    return peekToken(token);
  }

  /**
   * Check if a string has valid token format.
   */
  isValidFormat(token: string): boolean {
    return isValidTokenFormat(token);
  }
}
