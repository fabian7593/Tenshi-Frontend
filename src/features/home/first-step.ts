import { canManageBilling, getMySubscription, listPlans } from "@/features/billing/server";
import { listMembers } from "@/features/organizations/server";
import { can, canOpen, needsCompany, type SessionContext } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import { allNav } from "../navigation";
import type { HomeArea } from "./cards";

/** What a person can do first, with the page where it is done. The texts are `home.first.<step>`. */
export const FIRST_STEPS = {
  company: "/welcome",
  invite: "/org/invitations",
  choosePlan: "/billing/plans",
  sell: "/platform/plans",
} as const;
export type FirstStep = keyof typeof FIRST_STEPS;

const ORDER: Record<HomeArea, readonly FirstStep[]> = {
  app: ["company", "invite", "choosePlan"],
  platform: ["sell"],
};

/**
 * The steps of an area this person can do, in order, whether they are done or not. Inside the space of a client there is
 * none: the team and the plan of that company are not the ones of the person of the agency.
 */
export function stepsFor(area: HomeArea, context: SessionContext): FirstStep[] {
  if (needsCompany(context)) return area === "app" ? ["company"] : [];
  if (context.agencyAccess !== null) return [];
  return ORDER[area].filter(
    (step) =>
      step !== "company" &&
      canOpen(allNav, context, FIRST_STEPS[step]) &&
      (step !== "choosePlan" || canManageBilling(context)) &&
      (step !== "sell" || can(context, "plan.create")),
  );
}

/** Is the step still to do? When the backend does not answer it counts as done: a start page never insists by mistake. */
async function isPending(step: FirstStep, session: SessionData): Promise<boolean> {
  if (step === "company") return true;
  if (step === "invite") {
    const members = await listMembers(session, { size: 1 });
    return members.ok && members.value.total <= 1;
  }
  if (step === "choosePlan") {
    const mine = await getMySubscription(session);
    return mine.ok && mine.value.subscription === null && !mine.value.covered;
  }
  const plans = await listPlans(session, { size: 1 });
  return plans.ok && plans.value.total === 0;
}

/**
 * The one thing the start page of an area proposes: the first of its list that this person can do and is not done yet,
 * or `null`. A project that has its own first step («Create your first project») adds it here.
 */
export async function firstStepOf(
  area: HomeArea,
  context: SessionContext,
  session: SessionData,
): Promise<FirstStep | null> {
  for (const step of stepsFor(area, context)) if (await isPending(step, session)) return step;
  return null;
}
