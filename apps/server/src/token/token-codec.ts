import { createHmac } from 'crypto';

/**
 * Token Codec — encode/decode structured token with HMAC-SHA256 signature.
 *
 * Binary payload format (compact, no JSON overhead):
 *   figma_<base64url(binary_payload)>.<base64url(HMAC-SHA256(secret, payload_b64))>
 *
 * Binary payload layout (12 bytes):
 *   [0..7]  userId  — BigUInt64BE (8 bytes, supports up to 2^64-1)
 *   [8..11] timestamp — UInt32BE  (4 bytes, seconds since epoch 2024-01-01)
 *
 * Platform is implicit in the prefix ("figma_"), not stored in payload.
 * Timestamp uses a custom epoch (2024-01-01) with second precision,
 * giving ~136 years of range (until 2160).
 *
 * Result: payload = 16 chars base64url, signature = 43 chars, total ~66 chars
 * (vs ~126 chars with the old JSON format)
 *
 * Example token:
 *   figma_DinYEP6X4BoAAqGQ.kJf8x2Qw...
 */

export interface DecodedToken {
  platform: string;
  userId: string;
  createdAt: number;
}

const TOKEN_PREFIX = 'figma_';

/** Custom epoch: 2024-01-01T00:00:00Z (ms) */
const EPOCH_MS = 1704067200000;

/**
 * Compute HMAC-SHA256 signature (base64url-encoded).
 */
function sign(data: string, secret: string): string {
  return createHmac('sha256', secret).update(data).digest('base64url');
}

/**
 * Timing-safe string comparison to prevent timing attacks.
 */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

/**
 * Pack userId + timestamp into a 12-byte binary buffer.
 */
function packPayload(userId: string, timestampMs: number): Buffer {
  const buf = Buffer.alloc(12);
  buf.writeBigUInt64BE(BigInt(userId), 0);
  buf.writeUInt32BE(Math.floor((timestampMs - EPOCH_MS) / 1000), 8);
  return buf;
}

/**
 * Unpack a 12-byte binary buffer into userId + timestamp.
 */
function unpackPayload(buf: Buffer): { userId: string; createdAt: number } | null {
  if (buf.length !== 12) return null;
  const userId = buf.readBigUInt64BE(0).toString();
  const relativeSeconds = buf.readUInt32BE(8);
  const createdAt = relativeSeconds * 1000 + EPOCH_MS;
  return { userId, createdAt };
}

/**
 * Encode a token from structured data.
 *
 * @param _platform - Platform identifier (currently only "figma", embedded in prefix)
 * @param userId - User ID from the platform (numeric string)
 * @param secret - Server-side HMAC secret key
 * @param timestamp - Optional creation timestamp in ms (defaults to Date.now())
 * @returns Opaque token string: `figma_<payload>.<signature>` (~66 chars)
 */
export function encodeToken(
  _platform: string,
  userId: string,
  secret: string,
  timestamp?: number,
): string {
  const ts = timestamp ?? Date.now();
  const payloadBuf = packPayload(userId, ts);
  const payloadB64 = payloadBuf.toString('base64url');
  const signature = sign(payloadB64, secret);

  return `${TOKEN_PREFIX}${payloadB64}.${signature}`;
}

/**
 * Decode a token and verify its HMAC signature.
 * Returns null if the token is invalid, tampered, or incorrectly formatted.
 *
 * @param token - The opaque token string
 * @param secret - Server-side HMAC secret key
 * @returns Decoded token data, or null if invalid/tampered
 */
export function decodeToken(token: string, secret: string): DecodedToken | null {
  if (!token.startsWith(TOKEN_PREFIX)) return null;

  const body = token.slice(TOKEN_PREFIX.length);
  const dotIndex = body.indexOf('.');
  if (dotIndex === -1 || dotIndex === 0 || dotIndex === body.length - 1) return null;

  const payloadB64 = body.slice(0, dotIndex);
  const signatureB64 = body.slice(dotIndex + 1);

  // Verify HMAC signature — timing-safe comparison
  const expectedSig = sign(payloadB64, secret);
  if (!timingSafeEqual(signatureB64, expectedSig)) return null;

  // Decode binary payload
  try {
    const payloadBuf = Buffer.from(payloadB64, 'base64url');
    const data = unpackPayload(payloadBuf);
    if (!data) return null;

    return {
      platform: 'figma',
      userId: data.userId,
      createdAt: data.createdAt,
    };
  } catch {
    return null;
  }
}

/**
 * Peek at a token's payload WITHOUT verifying signature.
 * Useful for reading metadata (e.g. userId) for lookup purposes
 * before full validation. Do NOT trust this for auth decisions.
 *
 * @returns Decoded payload or null if format is wrong
 */
export function peekToken(token: string): DecodedToken | null {
  if (!token.startsWith(TOKEN_PREFIX)) return null;

  const body = token.slice(TOKEN_PREFIX.length);
  const dotIndex = body.indexOf('.');
  if (dotIndex === -1) return null;

  const payloadB64 = body.slice(0, dotIndex);

  try {
    const payloadBuf = Buffer.from(payloadB64, 'base64url');
    const data = unpackPayload(payloadBuf);
    if (!data) return null;

    return {
      platform: 'figma',
      userId: data.userId,
      createdAt: data.createdAt,
    };
  } catch {
    return null;
  }
}

/**
 * Check if a string looks like a valid token format (without verifying signature).
 */
export function isValidTokenFormat(token: string): boolean {
  if (!token.startsWith(TOKEN_PREFIX)) return false;
  const body = token.slice(TOKEN_PREFIX.length);
  const dotIndex = body.indexOf('.');
  return dotIndex > 0 && dotIndex < body.length - 1;
}
