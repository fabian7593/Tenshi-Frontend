import { assertValidEnvironment } from "@/lib/config/schema";

/**
 * Node-only part of the start check (it ends the process, an API that the edge runtime does not have). A bad
 * configuration stops the process (fails fast) after printing the NAMES of the problems, never their values:
 * leaving the server up would only answer errors.
 */
export function validateEnvironment(
  exit: (code: number) => never = (code) => process.exit(code),
): void {
  // `next build` imports the code without the runtime environment
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  try {
    assertValidEnvironment(process.env);
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Invalid configuration of Tenshi Frontend",
    );
    exit(1);
  }
}
