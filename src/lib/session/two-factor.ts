import { z } from "zod";
import { err, ok, type Result } from "../result";
import { seal, unseal, type SealKey, type UnsealError } from "./seal";

/** The 2FA challenge lives five minutes in its own sealed cookie. No password and no code are stored. */
export const CHALLENGE_TTL_SECONDS = 5 * 60;

export const challengeSchema = z.object({
  /** Opaque challenge that the backend returned after the password step. */
  challenge: z.string().min(1),
  /** Where to go after the code is accepted (already checked with the allow-list). */
  returnTo: z.string().nullable(),
});
export type TwoFactorChallenge = z.infer<typeof challengeSchema>;

export function sealChallenge(
  challenge: TwoFactorChallenge,
  keys: readonly SealKey[],
  now: number,
): string {
  return seal("two-factor", challenge, { keys, now, ttlSeconds: CHALLENGE_TTL_SECONDS });
}

export function openChallenge(
  value: string,
  keys: readonly SealKey[],
  now: number,
): Result<TwoFactorChallenge, UnsealError | "invalid"> {
  const opened = unseal("two-factor", value, { keys, now });
  if (!opened.ok) return err(opened.error);
  const parsed = challengeSchema.safeParse(opened.value.data);
  return parsed.success ? ok(parsed.data) : err("invalid");
}
