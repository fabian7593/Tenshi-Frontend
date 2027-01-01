import "server-only";
import type { SessionContext } from "@/lib/session/context";
import type { SessionData } from "@/lib/session/payload";
import type { PlanIntent } from "@/lib/session/plan-intent";
import { clearPlanIntent, readPlanIntent } from "@/lib/session/write";
import { savePlanIntent } from "./dal/plan-intent";

/**
 * The plan the person chose before paying. The SERVER keeps it (`plan_intent` of `GET /me/context`: it follows the
 * person to any device). The cookie of the browser holds what the person JUST chose in this browser, before having a
 * session (or before it reached the server): that choice is the newest, so it wins over an older one kept by the server,
 * and it replaces it there (`PUT /me/plan_intent`); then the cookie is dropped.
 * Writes cookies: call it from an action or a route handler, never while rendering.
 */
export async function settlePlanIntent(
  session: SessionData,
  context: SessionContext,
): Promise<PlanIntent | null> {
  const cookie = await readPlanIntent();
  const server: PlanIntent | null =
    context.planIntent === null
      ? null
      : {
          plan: context.planIntent.plan,
          price: context.planIntent.price,
          ...(context.planIntent.seats == null ? {} : { seats: context.planIntent.seats }),
        };
  // Who already has a plan is taken to choose one only right after choosing it: an older choice they left would send them there on
  // every sign-in, for as long as the server keeps it
  if (cookie === null) return context.planIntent?.hasPlan === true ? null : server;
  // The same choice twice (the number of people too): nothing to say to the server
  if (
    server !== null &&
    server.plan === cookie.plan &&
    server.price === cookie.price &&
    server.seats === cookie.seats
  ) {
    await clearPlanIntent();
    return server;
  }
  const saved = await savePlanIntent(session, cookie);
  // A refusal (the plan is gone or not public any more) will not get better: forget the cookie and fall back to what the
  // server has. A failure of the network may: the cookie stays and the choice still counts for this visit.
  if (saved.ok || (saved.error.kind === "http" && saved.error.status < 500))
    await clearPlanIntent();
  return saved.ok || saved.error.kind !== "http" || saved.error.status >= 500 ? cookie : server;
}
