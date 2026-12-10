import "server-only";
import { z } from "zod";
import { envelope, tenshi } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";

const waiting = envelope(z.array(z.object({ organization_id: z.union([z.string(), z.number()]) })));

/**
 * Whether an invitation of this company waits for the account (`GET /me/invitations`: only for a proven email). A failure
 * is a no: the link of the email still works.
 */
export async function waitsForInvitationOf(
  session: SessionData,
  organizationId: string,
): Promise<boolean> {
  const result = await tenshi().request({
    path: "/me/invitations",
    accessToken: session.at,
    schema: waiting,
  });
  return (
    result.ok && result.value.data.some((item) => String(item.organization_id) === organizationId)
  );
}
