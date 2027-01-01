import "server-only";
import { z } from "zod";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import { languageHeader } from "@/lib/i18n/backend-language";
import type { SessionData } from "@/lib/session/payload";
import type { FeatureFlag } from "../flag-words";

const named = z.object({ code: z.string(), name: z.string() });
const flagsWire = z.object({
  flags: z.array(
    z.object({
      name: z.string(),
      label: z.string().nullish(),
      description: z.string().nullish(),
      reach: z.enum(["off", "everyone", "some", "plans_only"]),
      roles: z.array(named),
      people: z.number(),
      percentage: z.number().nullish(),
      plans: z.array(named),
    }),
  ),
});

/**
 * `GET /features/flags`: every feature flag, described; read only. What only a plan gives is not one (nobody turns it on step by
 * step): it is chosen in the editor of the plan.
 */
export async function listFlags(session: SessionData): Promise<Result<FeatureFlag[], ApiError>> {
  const result = await tenshi().request({
    path: "/features/flags",
    accessToken: session.at,
    headers: await languageHeader(),
    schema: envelope(flagsWire),
  });
  if (!result.ok) return result;
  return {
    ok: true,
    value: result.value.data.flags.flatMap((flag) =>
      flag.reach === "plans_only"
        ? []
        : [
            {
              name: flag.name,
              label: flag.label ?? null,
              description: flag.description ?? "",
              reach: flag.reach,
              roles: flag.roles.map((role) => role.name),
              people: flag.people,
              percentage: flag.percentage ?? null,
              plans: flag.plans.map((plan) => plan.name),
            },
          ],
    ),
  };
}
