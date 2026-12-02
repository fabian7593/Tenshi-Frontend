import "server-only";
import { assertValidEnvironment, type WebConfig } from "./schema";

let cached: WebConfig | undefined;

/** The validated configuration of this process (read once). Throws with the problem names when invalid. */
export function getConfig(): WebConfig {
  cached ??= assertValidEnvironment(process.env);
  return cached;
}

/** For tests: forget the cached configuration. */
export function resetConfigForTests(): void {
  cached = undefined;
}
