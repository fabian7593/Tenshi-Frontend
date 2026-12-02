import "server-only";
import { readChallengeCookie } from "@/lib/session/write";

/** True when a 2FA challenge is waiting (the code page redirects to sign-in when it is not). */
export async function readChallengePending(): Promise<boolean> {
  return (await readChallengeCookie()) !== null;
}
