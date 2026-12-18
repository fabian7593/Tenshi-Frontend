import "server-only";
import { getAiFeatures } from "@/features/ai/server";
import { hasWallet } from "@/features/credits/server";
import type { SessionContext } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import { mayComplete } from "./access";
import { getAiForms } from "./dal/forms";
import type { AiOffer } from "./rules";

/**
 * Whether the form [key] has "Complete with AI" for this person: the page asks it and gives it to `useAiComplete` and
 * `<AiComplete>`. `null` without the module, the permission or the form, and when the backend does not answer: the form
 * works the same without it. The plan is asked after the forms: the ones of the platform (a notice for everybody) need none,
 * so the backend still lists them.
 */
export async function aiOfferOf(
  session: SessionData,
  context: SessionContext,
  key: string,
): Promise<AiOffer> {
  if (!mayComplete(context)) return null;
  const features = await getAiFeatures(session);
  if (!features.ok) return null;
  const piece = features.value.pieces.complete;
  if (piece !== "on" && piece !== "not_in_plan") return null;
  const forms = await getAiForms(session);
  const form = forms.ok ? forms.value.find((item) => item.key === key) : undefined;
  if (form === undefined) return piece === "not_in_plan" ? { kind: "not_in_plan" } : null;
  return { kind: "on", form, paid: form.charged && hasWallet(context) };
}
