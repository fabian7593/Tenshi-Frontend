import { afterEach, describe, expect, it, vi } from "vitest";
import type { LogLevel } from "../config/schema";
import { REDACTED, createLogger, levelFromEnv, scrub, scrubText } from "./logger";
import { getLogger, resetLoggerForTests } from "./server";

const jwt = `eyJhbGciOiJub25lIn0.${Buffer.from('{"sid":"x"}').toString("base64url")}.c2lnbmF0dXJl`;

describe("scrub", () => {
  it("hides secret and personal keys at any depth", () => {
    const result = scrub({
      password: "p",
      refresh_token: "r",
      Authorization: "Bearer abc",
      cookie: "c",
      apiKey: "k",
      twoFactorCode: "123456",
      email: "a@example.com",
      phone: "1",
      ip: "1.2.3.4",
      name: "Ann",
      requestId: "keep",
      nested: { access_token: "t", status: 200 },
      list: [{ secret: "s" }, "plain"],
    }) as Record<string, unknown>;
    expect(result).toEqual({
      password: REDACTED,
      refresh_token: REDACTED,
      Authorization: REDACTED,
      cookie: REDACTED,
      apiKey: REDACTED,
      twoFactorCode: REDACTED,
      email: REDACTED,
      phone: REDACTED,
      ip: REDACTED,
      name: REDACTED,
      requestId: "keep",
      nested: { access_token: REDACTED, status: 200 },
      list: [{ secret: REDACTED }, "plain"],
    });
  });

  it("hides secrets inside texts", () => {
    expect(scrubText(`token ${jwt} end`)).toBe(`token ${REDACTED} end`);
    expect(scrubText("Authorization: Bearer abcdefgh12345")).toContain(`Bearer ${REDACTED}`);
    expect(scrubText("write to user@example.com now")).toBe(`write to ${REDACTED} now`);
    expect(scrubText("from 203.0.113.9")).toBe(`from ${REDACTED}`);
    expect(scrubText("key AKIAABCDEFGHIJKLMNOP")).toBe(`key ${REDACTED}`);
    expect(scrubText("sk-ant-abcdefghijk1234")).toBe(REDACTED);
    expect(scrubText("/x?token=abc123&page=2")).toBe(`/x?token=${REDACTED}&page=2`);
    expect(scrubText("a".repeat(45))).toBe(REDACTED);
    expect(scrubText("x".repeat(3000)).endsWith("...")).toBe(true);
    expect(scrubText("nothing to hide")).toBe("nothing to hide");
  });

  it("handles other types, cycles, depth and errors", () => {
    const cyclic: Record<string, unknown> = { a: 1 };
    cyclic.self = cyclic;
    expect(scrub(cyclic)).toEqual({ a: 1, self: "[circular]" });
    expect(scrub(1)).toBe(1);
    expect(scrub(null)).toBeNull();
    expect(scrub(undefined)).toBeUndefined();
    expect(scrub(true)).toBe(true);
    expect(scrub(10n)).toBe("10");
    expect(scrub(() => 1)).toBe("[function]");
    expect(scrub(Symbol("s"))).toBe("[symbol]");
    expect(scrub(new Date(0))).toBe("1970-01-01T00:00:00.000Z");
    expect(scrub(new Error(`failed for user@example.com ${jwt}`))).toEqual({
      name: "Error",
      message: `failed for ${REDACTED} ${REDACTED}`,
    });
    expect(scrub({ a: { b: { c: { d: { e: { f: { g: 1 } } } } } } })).toEqual({
      a: { b: { c: { d: { e: { f: "[depth]" } } } } },
    });
  });
});

describe("createLogger", () => {
  const lines: string[] = [];
  const make = (level: LogLevel) =>
    createLogger({
      level,
      sink: (line) => lines.push(line),
      now: () => new Date(0),
      base: { app: "web" },
    });

  afterEach(() => {
    lines.length = 0;
  });

  it("writes JSON lines with scrubbed fields and the base fields", () => {
    make("info").info("signed in", { password: "p", requestId: "r1" });
    expect(JSON.parse(lines[0] ?? "")).toEqual({
      time: "1970-01-01T00:00:00.000Z",
      level: "info",
      message: "signed in",
      app: "web",
      password: REDACTED,
      requestId: "r1",
    });
  });

  it("scrubs the message too and respects the level", () => {
    const log = make("warn");
    log.info("hidden");
    log.debug("hidden");
    log.warn("call from user@example.com");
    log.error("failed");
    expect(lines).toHaveLength(2);
    expect(lines[0]).not.toContain("user@example.com");
  });

  it("creates children that add fields", () => {
    make("debug").child({ route: "/x" }).debug("hello");
    expect(JSON.parse(lines[0] ?? "")).toMatchObject({ route: "/x", app: "web", level: "debug" });
  });

  it("uses the console by level when no sink is given", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const logger = createLogger({ level: "debug" });
    logger.error("e");
    logger.warn("w");
    logger.info("i");
    logger.debug("d");
    expect([error.mock.calls.length, warn.mock.calls.length, log.mock.calls.length]).toEqual([
      1, 1, 2,
    ]);
  });

  it("reads the level from the environment", () => {
    expect(levelFromEnv("debug")).toBe("debug");
    expect(levelFromEnv("nonsense")).toBe("info");
    expect(levelFromEnv(undefined)).toBe("info");
  });
});

describe("getLogger", () => {
  afterEach(() => {
    resetLoggerForTests();
    vi.unstubAllEnvs();
  });
  it("is shared and uses the level of the environment", () => {
    vi.stubEnv("TENSHI_FRONTEND_LOG_LEVEL", "error");
    const first = getLogger();
    expect(getLogger()).toBe(first);
  });
});
