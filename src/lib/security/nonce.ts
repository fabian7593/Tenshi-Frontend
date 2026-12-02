import { randomBytes } from "node:crypto";

/** A new nonce for one request: 128 random bits in base64. */
export function generateNonce(): string {
  return randomBytes(16).toString("base64");
}

/** Request headers that the proxy sets for the pages; incoming copies are always dropped (never trusted). */
export const NONCE_HEADER = "x-nonce";
export const RETURN_TO_HEADER = "x-tenshi-return-to";
