import { Injectable, Inject, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { encodeToken, decodeToken, peekToken, isValidTokenFormat } from './token-codec.js';
import type { DecodedToken } from './token-codec.js';
import { TokenStore } from './token.store.js';

/**
 * HMAC secret for token signing. In production, load from env variable.
 * Changing this secret will invalidate all existing tokens.
 */
const TOKEN_SECRET = process.env.TOKEN_SECRET || 'vibe-design-default-secret-change-in-production';

/** Max token inactivity period before cleanup (30 days) */
const TOKEN_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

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
 * Architecture: Memory Map (hot cache) + SQLite (persistent storage).
 * - All read operations go through the in-memory Map (zero latency).
 * - All write operations update both the Map and SQLite simultaneously.
 * - On startup, all tokens are loaded from SQLite into memory.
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
export class TokenService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TokenService.name);
  private readonly tokens = new Map<string, TokenInfo>();

  constructor(@Inject(TokenStore) private readonly store: TokenStore) {}

  onModuleInit(): void {
    // Clean expired tokens (inactive > 30 days)
    const cleaned = this.store.cleanExpired(TOKEN_MAX_AGE_MS);
    if (cleaned > 0) {
      this.logger.log(`Cleaned ${cleaned} expired token(s) from database`);
    }

    // Load all persisted tokens into memory
    const persisted = this.store.loadAll();
    for (const info of persisted) {
      this.tokens.set(info.token, info);
    }
    this.logger.log(`Loaded ${persisted.length} token(s) from database`);
  }

  onModuleDestroy(): void {
    this.store.close();
  }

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
    this.store.save(info);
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
      this.store.updateLastSeen(existingToken, existing.lastSeenAt);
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
    this.store.save(info);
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
    if (count > 0) {
      this.store.deleteByUser(platform, userId);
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
      this.store.updateLastSeen(token, info.lastSeenAt);
    }
  }

  revokeToken(token: string): boolean {
    const deleted = this.tokens.delete(token);
    if (deleted) {
      this.store.delete(token);
    }
    return deleted;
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
