import "server-only";
import { createHmac, hkdfSync, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { SessionKey } from "@/lib/config/schema";
import { isPublicKey } from "./rules";

/**
 * The ticket of a page of a visitor: which chat it is and where it was opened, decided by the server when it drew the
 * page and signed (HMAC-SHA256 with a key derived from the session keys of the web). Every question of the page brings
 * it back, so the code of the page cannot say it is somewhere else. It holds nothing secret.
 */

const TTL_MS = 12 * 60 * 60 * 1000;
const SALT = Buffer.from("tenshi-web/customer-chat/v1");

const payloadSchema = z.object({ k: z.string(), o: z.string().min(1).max(200), e: z.number() });

export interface Ticket {
  key: string;
  origin: string;
}

const signingKey = (master: Buffer): Buffer =>
  Buffer.from(hkdfSync("sha256", master, SALT, Buffer.from("purpose:embed-ticket"), 32));

const signatureOf = (master: Buffer, keyId: string, payload: string): Buffer =>
  createHmac("sha256", signingKey(master)).update(`${keyId}.${payload}`).digest();

/** Signs [ticket] with the first key. */
export function signTicket(ticket: Ticket, keys: readonly SessionKey[], now = Date.now()): string {
  const current = keys[0];
  if (current === undefined) throw new Error("no sealing key is configured");
  const payload = Buffer.from(
    JSON.stringify({ k: ticket.key, o: ticket.origin, e: now + TTL_MS }),
  ).toString("base64url");
  return `${current.id}.${payload}.${signatureOf(current.key, current.id, payload).toString("base64url")}`;
}

/** The ticket, or null when it is not one, was changed or is too old. Every key opens it, so keys rotate. */
export function openTicket(
  value: unknown,
  keys: readonly SessionKey[],
  now = Date.now(),
): Ticket | null {
  if (typeof value !== "string" || value.length > 1000) return null;
  const parts = value.split(".");
  if (parts.length !== 3) return null;
  const [keyId = "", payload = "", signature = ""] = parts;
  const entry = keys.find((one) => one.id === keyId);
  if (entry === undefined) return null;
  const expected = signatureOf(entry.key, keyId, payload);
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  let data: unknown;
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const parsed = payloadSchema.safeParse(data);
  if (!parsed.success || parsed.data.e < now || !isPublicKey(parsed.data.k)) return null;
  return { key: parsed.data.k, origin: parsed.data.o };
}
