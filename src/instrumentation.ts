/**
 * Runs once when the server starts. The check that can end the process lives in a Node-only module, loaded only
 * when the runtime is Node, so the edge bundle never sees `process.exit`.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { validateEnvironment } = await import("./instrumentation-node");
  validateEnvironment();
}
