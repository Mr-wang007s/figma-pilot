import { Injectable, Logger } from '@nestjs/common';
import Database from 'better-sqlite3';
import type { Database as DatabaseType } from 'better-sqlite3';
import { join, dirname } from 'path';
import { mkdirSync, existsSync } from 'fs';
import type { TokenInfo } from './token.service.js';

/** Default database path — can be overridden via TOKEN_DB_PATH env var */
const DEFAULT_DB_PATH = join(process.cwd(), 'data', 'tokens.db');

/**
 * TokenStore — SQLite persistence layer for token data.
 *
 * Uses better-sqlite3 (synchronous API) for zero-overhead reads/writes.
 * All operations are synchronous and use prepared statements for performance.
 */
@Injectable()
export class TokenStore {
  private readonly logger = new Logger(TokenStore.name);
  private readonly db: DatabaseType;

  // Prepared statements — cached for performance
  private readonly stmtSave;
  private readonly stmtDelete;
  private readonly stmtDeleteByUser;
  private readonly stmtUpdateLastSeen;
  private readonly stmtLoadAll;
  private readonly stmtCleanExpired;

  constructor() {
    const dbPath = process.env.TOKEN_DB_PATH || DEFAULT_DB_PATH;

    // Ensure data directory exists
    const dir = dirname(dbPath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
      this.logger.log(`Created data directory: ${dir}`);
    }

    this.db = new Database(dbPath);
    this.logger.log(`SQLite database opened: ${dbPath}`);

    // Enable WAL mode for better concurrent read performance
    this.db.pragma('journal_mode = WAL');

    // Create table if not exists
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS tokens (
        token     TEXT PRIMARY KEY,
        platform  TEXT NOT NULL,
        user_id   TEXT NOT NULL,
        created_at  INTEGER NOT NULL,
        last_seen_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_tokens_user
        ON tokens (platform, user_id);
    `);
    this.logger.log('Token table initialized');

    // Prepare statements
    this.stmtSave = this.db.prepare(`
      INSERT OR REPLACE INTO tokens (token, platform, user_id, created_at, last_seen_at)
      VALUES (@token, @platform, @userId, @createdAt, @lastSeenAt)
    `);

    this.stmtDelete = this.db.prepare(
      'DELETE FROM tokens WHERE token = ?',
    );

    this.stmtDeleteByUser = this.db.prepare(
      'DELETE FROM tokens WHERE platform = ? AND user_id = ?',
    );

    this.stmtUpdateLastSeen = this.db.prepare(
      'UPDATE tokens SET last_seen_at = ? WHERE token = ?',
    );

    this.stmtLoadAll = this.db.prepare(
      'SELECT token, platform, user_id AS userId, created_at AS createdAt, last_seen_at AS lastSeenAt FROM tokens',
    );

    this.stmtCleanExpired = this.db.prepare(
      'DELETE FROM tokens WHERE last_seen_at < ?',
    );
  }

  /** Save or update a token record */
  save(info: TokenInfo): void {
    this.stmtSave.run(info);
  }

  /** Delete a single token. Returns true if a row was deleted. */
  delete(token: string): boolean {
    const result = this.stmtDelete.run(token);
    return result.changes > 0;
  }

  /** Delete all tokens for a specific platform + userId. Returns count of deleted rows. */
  deleteByUser(platform: string, userId: string): number {
    const result = this.stmtDeleteByUser.run(platform, userId);
    return result.changes;
  }

  /** Update the lastSeenAt timestamp for a token */
  updateLastSeen(token: string, timestamp: number): void {
    this.stmtUpdateLastSeen.run(timestamp, token);
  }

  /** Load all tokens from the database */
  loadAll(): TokenInfo[] {
    return this.stmtLoadAll.all() as TokenInfo[];
  }

  /** Delete tokens that haven't been seen for longer than maxAgeMs. Returns count of deleted rows. */
  cleanExpired(maxAgeMs: number): number {
    const cutoff = Date.now() - maxAgeMs;
    const result = this.stmtCleanExpired.run(cutoff);
    return result.changes;
  }

  /** Close the database connection gracefully */
  close(): void {
    this.db.close();
    this.logger.log('SQLite database connection closed');
  }
}
