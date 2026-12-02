import { LOG_LEVELS, type LogLevel } from "../config/schema";

export const REDACTED = "[redacted]";

/** Keys whose value is never logged, whatever it holds. */
const SECRET_KEY =
  /pass(word|wd)?|secret|token|authorization|cookie|api[-_]?key|session|credential|private|bearer|otp|2fa|two[-_]?factor|recovery|challenge|(^|[-_])(code|pin|jwt|sid|key|keys|hash)($|[-_])/i;
/** Keys that hold personal data. */
const PERSONAL_KEY =
  /(^|[-_])(e[-_]?mail|phone|mobile|address|name|first[-_]?name|last[-_]?name|surname|birth|dni|ssn|ip|ip[-_]?address|user[-_]?agent|latitude|longitude)($|[-_])/i;

/** Patterns that give a secret away inside a text. */
const TEXT_PATTERNS: readonly [RegExp, string][] = [
  [/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]*/g, REDACTED],
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]{8,}/gi, `$1 ${REDACTED}`],
  [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, REDACTED],
  [/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, REDACTED],
  [/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g, REDACTED],
  [/\b(?:sk|pk|rk)[-_](?:live|test|ant)[-_A-Za-z0-9]{8,}/g, REDACTED],
  [
    /([?&](?:token|code|key|api[-_]?key|password|secret|refresh[-_]?token|access[-_]?token)=)[^&\s]+/gi,
    `$1${REDACTED}`,
  ],
  [/\b[A-Za-z0-9+/_-]{40,}={0,2}(?![A-Za-z0-9])/g, REDACTED],
];

const MAX_DEPTH = 6;
const MAX_STRING = 2000;

export function scrubText(text: string): string {
  let result = text.length > MAX_STRING ? `${text.slice(0, MAX_STRING)}...` : text;
  for (const [pattern, replacement] of TEXT_PATTERNS) result = result.replace(pattern, replacement);
  return result;
}

/** Copy of `value` with secrets and personal data replaced. Never throws; handles cycles and deep objects. */
export function scrub(value: unknown, depth = 0, seen: WeakSet<object> = new WeakSet()): unknown {
  if (typeof value === "string") return scrubText(value);
  if (
    value === null ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    value === undefined
  )
    return value;
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "function" || typeof value === "symbol") return `[${typeof value}]`;
  if (value instanceof Error) return { name: value.name, message: scrubText(value.message) };
  if (value instanceof Date) return value.toISOString();
  if (depth >= MAX_DEPTH) return "[depth]";
  if (seen.has(value)) return "[circular]";
  seen.add(value);
  if (Array.isArray(value)) return value.map((item) => scrub(item, depth + 1, seen));
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    out[key] =
      SECRET_KEY.test(key) || PERSONAL_KEY.test(key) ? REDACTED : scrub(item, depth + 1, seen);
  }
  return out;
}

export interface LogSink {
  (line: string, level: LogLevel): void;
}

export interface Logger {
  error(message: string, fields?: Record<string, unknown>): void;
  warn(message: string, fields?: Record<string, unknown>): void;
  info(message: string, fields?: Record<string, unknown>): void;
  debug(message: string, fields?: Record<string, unknown>): void;
  child(fields: Record<string, unknown>): Logger;
}

export interface LoggerOptions {
  level?: LogLevel;
  sink?: LogSink;
  now?: () => Date;
  base?: Record<string, unknown>;
}

const defaultSink: LogSink = (line, level) => {
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
};

/** Reads the level from the environment; an unknown value falls back to "info". */
export function levelFromEnv(value: string | undefined): LogLevel {
  return LOG_LEVELS.find((level) => level === value) ?? "info";
}

/** Structured logger (one JSON line per event). Everything it prints goes through `scrub`. */
export function createLogger(options: LoggerOptions = {}): Logger {
  const threshold = LOG_LEVELS.indexOf(options.level ?? "info");
  const sink = options.sink ?? defaultSink;
  const now = options.now ?? (() => new Date());
  const base = options.base ?? {};

  const write = (level: LogLevel, message: string, fields?: Record<string, unknown>): void => {
    if (LOG_LEVELS.indexOf(level) > threshold) return;
    const entry = {
      time: now().toISOString(),
      level,
      message: scrubText(message),
      ...(scrub({ ...base, ...fields }) as object),
    };
    sink(JSON.stringify(entry), level);
  };

  return {
    error: (message, fields) => {
      write("error", message, fields);
    },
    warn: (message, fields) => {
      write("warn", message, fields);
    },
    info: (message, fields) => {
      write("info", message, fields);
    },
    debug: (message, fields) => {
      write("debug", message, fields);
    },
    child: (fields) => createLogger({ ...options, base: { ...base, ...fields } }),
  };
}
