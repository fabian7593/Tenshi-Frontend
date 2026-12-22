import "server-only";
import { z } from "zod";
import { envelope, tenshi } from "@/lib/tenshi";
import { languageHeader } from "@/lib/i18n/backend-language";
import { INVITATION_STATUSES } from "../invitations-rules";
import type { LinkInvitation } from "../link-invitation-rules";

const previewSchema = envelope(
  z.object({
    id: z.union([z.string(), z.number()]),
    organization_name: z.string(),
    agency_name: z.string().nullish(),
    role_name: z.string().nullish(),
    email_hint: z.string(),
    status: z.enum(INVITATION_STATUSES),
    expires_at: z.string().nullish(),
  }),
);

/**
 * `POST /public/invitation`: what the link of an invitation says (its token waits in a cookie), before signing in and
 * before joining. `gone`: the link opens nothing any more. `unknown`: the backend could not answer, and the screen says
 * only that there is an invitation, as it can still be accepted.
 */
export async function readLinkInvitation(token: string): Promise<LinkInvitation> {
  const result = await tenshi().request({
    method: "POST",
    path: "/public/invitation",
    headers: await languageHeader(),
    body: { token },
    schema: previewSchema,
  });
  if (!result.ok) {
    const gone = result.error.kind === "http" && [400, 404].includes(result.error.status);
    return { kind: gone ? "gone" : "unknown" };
  }
  const data = result.value.data;
  return {
    kind: "found",
    id: String(data.id),
    company: data.organization_name,
    agency: data.agency_name ?? null,
    role: data.role_name ?? null,
    emailHint: data.email_hint,
    status: data.status,
    expiresAt: data.expires_at ?? null,
  };
}
