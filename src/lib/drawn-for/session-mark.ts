import { readClaims, type SessionData } from "../session/payload";
import { SIGNED_OUT, writeMark } from "./mark";

/** The mark of a session, read from the token the backend gave: who it is, and the company it works in. */
export function markOf(session: SessionData | null): string {
  if (session === null) return SIGNED_OUT;
  const { account, org, support } = readClaims(session.at);
  return writeMark({ account: account ?? "", company: org, support });
}
