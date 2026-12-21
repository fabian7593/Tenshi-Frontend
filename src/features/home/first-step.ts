import { canManageBilling } from "@/features/billing/server";
import { can, canOpen, type NavArea, type SessionContext } from "@/lib/session";
import { allNav } from "../navigation";

/** What a person can do first, with the page where it is done. The texts are `home.first.<step>`. */
export const FIRST_STEPS = {
  invite: "/org/invitations",
  choosePlan: "/billing/plans",
  sell: "/platform/plans",
  users: "/platform/users",
  profile: "/account",
} as const;
export type FirstStep = keyof typeof FIRST_STEPS;

const ORDER: Partial<Record<NavArea, readonly FirstStep[]>> = {
  app: ["invite", "choosePlan"],
  platform: ["sell", "users"],
};

/**
 * The one thing the start page of an area proposes: the first of its list that this person can open, and their own
 * account when there is none. A project that has its own start page replaces `AreaHome` and this file.
 */
export function firstStepOf(area: NavArea, context: SessionContext): FirstStep {
  const open = (step: FirstStep) =>
    canOpen(allNav, context, FIRST_STEPS[step]) &&
    (step !== "choosePlan" || canManageBilling(context)) &&
    (step !== "sell" || can(context, "plan.create"));
  return ORDER[area]?.find(open) ?? "profile";
}
