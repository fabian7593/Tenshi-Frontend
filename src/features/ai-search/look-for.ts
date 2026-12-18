import type { Found } from "./rules";

/** What came of a search. `busy`: too many in a minute; `failed`: no connection, or it could not be done. */
export type Looked = { kind: "found"; found: Found } | { kind: "busy" } | { kind: "failed" };

/** Asks the route of the web for what is about [question]. It never throws: the screens of the palette go on alone. */
export async function lookFor(question: string, signal: AbortSignal): Promise<Looked> {
  try {
    const response = await fetch("/ai/search", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ question }),
      signal,
    });
    if (response.ok) return { kind: "found", found: (await response.json()) as Found };
    return { kind: response.status === 429 ? "busy" : "failed" };
  } catch {
    return { kind: "failed" };
  }
}
