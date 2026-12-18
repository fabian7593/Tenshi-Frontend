import { unstable_rethrow } from "next/navigation";
import type { ErrorView } from "@/lib/api-error";

/**
 * The answer of an action, also when it never arrived (no connection): then the window stays with what the person wrote
 * and says so, instead of the whole page turning into an error. A trip to another page (sign in) goes on.
 */
export async function settled<A>(work: Promise<A>): Promise<A | { ok?: false; view: ErrorView }> {
  try {
    return await work;
  } catch (error) {
    unstable_rethrow(error);
    return { view: { kind: "unavailable" } };
  }
}
