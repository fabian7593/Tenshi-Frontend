import "server-only";
import { z } from "zod";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData, Tokens } from "@/lib/session/payload";

const organizationsSchema = envelope(
  z.array(
    z.object({
      organization_id: z.union([z.string(), z.number()]),
      name: z.string(),
      role_code: z.string().nullish(),
      current: z.boolean().nullish(),
      /** Backend 2.1 (platform console): `suspended` when the platform stopped the company (switching into it answers 403). */
      status: z.enum(["active", "suspended"]).nullish(),
      /** Only the owner of the company is told why. */
      suspended_reason: z.string().nullish(),
    }),
  ),
);
const tokensSchema = envelope(
  z.object({ access_token: z.string().min(1), refresh_token: z.string().min(1) }),
);

export interface OrganizationChoice {
  id: string;
  name: string;
  /** Code of the role of the person in that company. */
  role: string;
  current: boolean;
  /** The platform suspended the company: it is listed, but nobody enters it. */
  suspended: boolean;
  /** Why, when the person is the owner (the backend tells nobody else); `null` otherwise. */
  suspendedReason: string | null;
}

/** `GET /me/organizations`: where the user belongs (multi-tenant mode). */
export async function listOrganizations(
  session: SessionData,
): Promise<Result<OrganizationChoice[], ApiError>> {
  const result = await tenshi().request({
    path: "/me/organizations",
    accessToken: session.at,
    schema: organizationsSchema,
  });
  if (!result.ok) return result;
  return {
    ok: true,
    value: result.value.data.map((item) => ({
      id: String(item.organization_id),
      name: item.name,
      role: item.role_code ?? "",
      current: item.current === true,
      suspended: item.status === "suspended",
      suspendedReason: item.suspended_reason ?? null,
    })),
  };
}

/** `POST /me/organization`: enters an organization; the answer has new tokens (the old ones are closed). */
export async function enterOrganization(
  session: SessionData,
  organizationId: string,
): Promise<Result<Tokens, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/me/organization",
    body: { organization_id: organizationId },
    accessToken: session.at,
    schema: tokensSchema,
  });
  if (!result.ok) return result;
  return {
    ok: true,
    value: {
      accessToken: result.value.data.access_token,
      refreshToken: result.value.data.refresh_token,
    },
  };
}
