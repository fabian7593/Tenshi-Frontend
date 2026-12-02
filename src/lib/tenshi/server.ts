import "server-only";
import { getConfig } from "@/lib/config/server";
import { createTenshiClient, type TenshiClient } from "./client";

let cached: TenshiClient | undefined;

/** The client of this process, built from the validated configuration. Used by dal/ files only. */
export function tenshi(): TenshiClient {
  if (cached === undefined) {
    const config = getConfig();
    cached = createTenshiClient({
      baseUrl: config.apiUrl,
      apiKey: config.apiKey,
      timeoutMs: config.apiTimeoutMs,
    });
  }
  return cached;
}

/** For tests. */
export function resetTenshiForTests(): void {
  cached = undefined;
}
