import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { z } from "zod";
import { err, ok, type Result } from "../result";

/**
 * Sealed values (cookies): AES-256-GCM with a key derived per purpose (HKDF-SHA256) from a master key that
 * has an id. The first key seals; every key opens, so keys rotate without signing anybody out.
 *
 * Format: `v1.<key id>.<base64url(iv | ciphertext | tag)>`. The purpose and the key id are authenticated
 * (additional data), so a value sealed for one purpose never opens for another.
 */

export interface SealKey {
  id: string;
  key: Buffer;
}

export type SealPurpose = "session" | "two-factor" | "return-path" | "flow" | "site";

export type UnsealError = "malformed" | "unknown_key" | "tampered" | "expired";

export interface Unsealed<T> {
  data: T;
  /** The value was sealed with an older key: seal it again with the current one. */
  rotated: boolean;
  /** Expiry of the seal, in epoch milliseconds. */
  expiresAt: number;
}

const VERSION = "v1";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const HKDF_SALT = Buffer.from("tenshi-web/seal/v1");

const envelopeSchema = z.object({ e: z.number(), d: z.unknown() });

function deriveKey(master: Buffer, purpose: SealPurpose): Buffer {
  return Buffer.from(hkdfSync("sha256", master, HKDF_SALT, Buffer.from(`purpose:${purpose}`), 32));
}

function additionalData(purpose: SealPurpose, keyId: string): Buffer {
  return Buffer.from(`tenshi-web:${VERSION}:${purpose}:${keyId}`);
}

export interface SealOptions {
  keys: readonly SealKey[];
  ttlSeconds: number;
  now?: number;
}

/** Seals `data` with the first key. */
export function seal(purpose: SealPurpose, data: unknown, options: SealOptions): string {
  const current = options.keys[0];
  if (current === undefined) throw new Error("no sealing key is configured");
  const now = options.now ?? Date.now();
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(current.key, purpose), iv);
  cipher.setAAD(additionalData(purpose, current.id));
  const plain = Buffer.from(JSON.stringify({ e: now + options.ttlSeconds * 1000, d: data }));
  const sealed = Buffer.concat([cipher.update(plain), cipher.final()]);
  const body = Buffer.concat([iv, sealed, cipher.getAuthTag()]).toString("base64url");
  return `${VERSION}.${current.id}.${body}`;
}

export interface UnsealOptions {
  keys: readonly SealKey[];
  now?: number;
}

/** Opens a sealed value. Never throws: every failure is a reason. */
export function unseal(
  purpose: SealPurpose,
  value: string,
  options: UnsealOptions,
): Result<Unsealed<unknown>, UnsealError> {
  const parts = value.split(".");
  const [version, keyId, body] = parts;
  if (parts.length !== 3 || version !== VERSION || keyId === undefined || body === undefined) {
    return err("malformed");
  }
  const index = options.keys.findIndex((entry) => entry.id === keyId);
  const entry = options.keys[index];
  if (entry === undefined) return err("unknown_key");

  const raw = Buffer.from(body, "base64url");
  if (raw.length < IV_BYTES + TAG_BYTES + 1) return err("malformed");
  const iv = raw.subarray(0, IV_BYTES);
  const tag = raw.subarray(raw.length - TAG_BYTES);
  const encrypted = raw.subarray(IV_BYTES, raw.length - TAG_BYTES);

  let plain: Buffer;
  try {
    const decipher = createDecipheriv("aes-256-gcm", deriveKey(entry.key, purpose), iv);
    decipher.setAAD(additionalData(purpose, entry.id));
    decipher.setAuthTag(tag);
    plain = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  } catch {
    return err("tampered");
  }

  let parsed: z.infer<typeof envelopeSchema>;
  try {
    parsed = envelopeSchema.parse(JSON.parse(plain.toString("utf8")));
  } catch {
    return err("tampered");
  }
  if (parsed.e <= (options.now ?? Date.now())) return err("expired");
  return ok({ data: parsed.d, rotated: index > 0, expiresAt: parsed.e });
}
