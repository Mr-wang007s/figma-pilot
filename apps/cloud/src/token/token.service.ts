import { Injectable, OnModuleInit } from '@nestjs/common';

/**
 * API Key based authentication service.
 * 
 * The API Key is configured via the `API_KEY` environment variable.
 * If not set, a random key is generated at startup and logged to console.
 * 
 * Unlike the previous dynamic token system, this key is:
 * - Fixed and persistent across restarts (when set via env var)
 * - Configured once, used forever (like Notion API key)
 * - Used as the internal channel identifier for WebSocket/MCP routing
 */
@Injectable()
export class TokenService implements OnModuleInit {
  private apiKey = '';
  private lastSeenAt = 0;

  onModuleInit() {
    const envKey = process.env.API_KEY;
    if (envKey) {
      this.apiKey = envKey;
      console.log(`[Auth] API Key loaded from environment (${this.apiKey.substring(0, 8)}...)`);
    } else {
      // Generate a random key for development; log it so the user can grab it
      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
      let key = 'fp_';
      for (let i = 0; i < 32; i++) {
        key += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      this.apiKey = key;
      console.log(`[Auth] No API_KEY env var set. Generated random key: ${this.apiKey}`);
      console.log(`[Auth] Set the API_KEY environment variable for a persistent key.`);
    }
    this.lastSeenAt = Date.now();
  }

  /** Returns the configured API key */
  getApiKey(): string {
    return this.apiKey;
  }

  /** Validate if a given key matches the configured API key */
  validateToken(key: string): boolean {
    return key === this.apiKey;
  }

  /** Track activity */
  refreshLastSeen(_key?: string): void {
    this.lastSeenAt = Date.now();
  }

  /** For health check - always 1 if key is configured */
  getActiveCount(): number {
    return this.apiKey ? 1 : 0;
  }

  /** Get last seen timestamp */
  getLastSeenAt(): number {
    return this.lastSeenAt;
  }
}
