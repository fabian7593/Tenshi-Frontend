"use server";

import { revalidatePath } from "next/cache";
import { acceptedConsents } from "../consent-gate-rules";
import { acceptConsents } from "../dal/consents";
import { requireContext } from "../require-context";

export interface ConsentGateState {
  /** `required`: a box was not ticked. `failed`: the backend did not take it. */
  error?: "required" | "failed";
  done?: boolean;
}

/**
 * `POST /privacy/consents/batch` with what the backend says is missing (the versions come from the context of the
 * session, never from the browser). The browser only says which boxes were ticked. Then the app pages open.
 */
export async function acceptTermsAction(
  _previous: ConsentGateState,
  formData: FormData,
): Promise<ConsentGateState> {
  const { session, context } = await requireContext();
  if (context.consentsMissing.length === 0) return { done: true };
  const accepted = acceptedConsents(
    context.consentsMissing,
    (type) => formData.get(`consent_${type}`) === "on",
  );
  if (accepted === null) return { error: "required" };
  const result = await acceptConsents(session, accepted);
  if (!result.ok) return { error: "failed" };
  revalidatePath("/", "layout");
  return { done: true };
}
