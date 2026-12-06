import { redirect } from "next/navigation";
import { writeInvitationToken } from "@/lib/session/write";

/** What an invitation token looks like: URL-safe characters, 20 to 200 of them (as the backend asks). */
const TOKEN = /^[A-Za-z0-9_-]{20,200}$/;

/**
 * The link of an invitation email. It only keeps the token for the welcome page (the person may still have to sign
 * in) and goes there; the backend decides if the invitation still works when the person presses "Join".
 */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (TOKEN.test(token)) await writeInvitationToken(token);
  return redirect("/welcome");
}
