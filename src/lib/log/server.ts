import { createLogger, levelFromEnv, type Logger } from "./logger";

let shared: Logger | undefined;

/** The logger of this process; its level comes from TENSHI_FRONTEND_LOG_LEVEL. */
export function getLogger(): Logger {
  shared ??= createLogger({ level: levelFromEnv(process.env.TENSHI_FRONTEND_LOG_LEVEL) });
  return shared;
}

export function resetLoggerForTests(): void {
  shared = undefined;
}
