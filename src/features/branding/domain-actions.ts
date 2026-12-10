"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { getConfig } from "@/lib/config/server";
import { can } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import { endSession, requireContext } from "@/features/auth/server";
import { currentCompanySite, forgetDomain } from "@/features/site/server";
import { getBranding } from "./dal/branding";
import { proofOf, removeDomain, saveDomain, verifyDomain } from "./dal/domain";
import { DOMAIN_INPUT_MAX, domainFrom, type DomainState } from "./domain-rules";

const NO_PERMISSION: ErrorView = { kind: "forbidden" };
const PAGE = "/org/brand";

const refuse = (code: "required" | "too_long"): DomainState => ({
  view: {
    kind: "refused",
    issues: [
      {
        field: "domain",
        code,
        ...(code === "too_long" ? { params: { max: DOMAIN_INPUT_MAX } } : {}),
      },
    ],
  },
});

/** The session of a person who may change the brand of the company they work in, or `null`. */
async function editor() {
  const { session, context } = await requireContext();
  return can(context, "organization.update") ? session : null;
}

/** The own domain this page is at, or `null`. Asked before a change: after it, the domain may already be nobody's. */
const hereNow = async (): Promise<string | null> => (await currentCompanySite())?.host ?? null;

/**
 * This domain stopped opening. Who was at it goes on at the main address; their session was only of that domain, so it is
 * closed with it.
 */
async function leave(
  session: SessionData,
  domain: string | null,
  here: string | null,
): Promise<void> {
  if (domain === null) return;
  forgetDomain(domain);
  if (here !== domain) return;
  await endSession(session);
  return redirect(`${getConfig().origin}/sign-in`);
}

/** Saves the domain the person typed; the page then shows its two records. Every rule is of the backend. */
export async function saveDomainAction(
  _previous: DomainState,
  data: FormData,
): Promise<DomainState> {
  const session = await editor();
  if (session === null) return { view: NO_PERMISSION };
  const domain = domainFrom(data.get("domain"));
  if (domain === "") return refuse("required");
  if (domain.length > DOMAIN_INPUT_MAX) return refuse("too_long");
  const [before, here] = await Promise.all([getBranding(session), hereNow()]);
  if (!before.ok) return { view: errorViewOf(before.error) };
  const result = await saveDomain(session, domain);
  if (!result.ok) return { view: errorViewOf(result.error), proof: proofOf(result.error) };
  forgetDomain(domain);
  const old = before.value.domain?.domain ?? null;
  if (old !== domain) await leave(session, old, here);
  revalidatePath(PAGE);
  return { ok: true };
}

/** Asks the DNS now. A domain that was just proved opens at once: what this web remembered of it is forgotten. */
export async function verifyDomainAction(): Promise<DomainState> {
  const session = await editor();
  if (session === null) return { view: NO_PERMISSION };
  const result = await verifyDomain(session);
  if (!result.ok) return { view: errorViewOf(result.error) };
  const { domain, check } = result.value;
  if (check.verified) {
    if (domain !== null) forgetDomain(domain);
    revalidatePath(PAGE);
  }
  return { ok: true, check };
}

/** Removes the domain: the app stops opening there and the way in is `/o/{slug}` again. */
export async function removeDomainAction(): Promise<DomainState> {
  const session = await editor();
  if (session === null) return { view: NO_PERMISSION };
  const [before, here] = await Promise.all([getBranding(session), hereNow()]);
  const result = await removeDomain(session);
  if (!result.ok) return { view: errorViewOf(result.error) };
  await leave(session, before.ok ? (before.value.domain?.domain ?? null) : here, here);
  revalidatePath(PAGE);
  return { ok: true };
}
