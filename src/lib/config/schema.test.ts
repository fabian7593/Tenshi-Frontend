import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { productionEnv } from "../../../test/helpers";
import {
  assertValidEnvironment,
  describeProblems,
  parseEnvironment,
  parseSessionKeys,
  type ConfigResult,
} from "./schema";

const problemsOf = (result: ConfigResult) => (result.ok ? [] : result.problems);
const names = (result: ConfigResult) => problemsOf(result).map((problem) => problem.name);

describe("parseEnvironment in production", () => {
  it("accepts strong values and returns the typed configuration", () => {
    const result = parseEnvironment(productionEnv());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.config.origin).toBe("https://app.example.com");
      expect(result.config.secureOrigin).toBe(true);
      expect(result.config.sessionKeys.map((entry) => entry.id)).toEqual(["v2", "v1"]);
      expect(result.config.apiTimeoutMs).toBe(10_000);
      expect(result.config.trustedProxyHops).toBe(1);
      expect(result.config.logLevel).toBe("info");
      expect(result.config.production).toBe(true);
    }
  });

  it("reports every missing variable by name", () => {
    const result = parseEnvironment({ NODE_ENV: "production" });
    expect(names(result).sort()).toEqual([
      "TENSHI_API_KEY",
      "TENSHI_API_URL",
      "TENSHI_FRONTEND_ORIGIN",
      "TENSHI_FRONTEND_SESSION_KEYS",
    ]);
  });

  it("treats blank values as missing", () => {
    expect(names(parseEnvironment(productionEnv({ TENSHI_API_KEY: "   " })))).toEqual([
      "TENSHI_API_KEY",
    ]);
  });

  it("rejects a short API key, a development one and a key with few different characters", () => {
    expect(
      problemsOf(parseEnvironment(productionEnv({ TENSHI_API_KEY: "short" })))[0]?.problem,
    ).toMatch(/shorter than 32/);
    expect(
      problemsOf(
        parseEnvironment(
          productionEnv({ TENSHI_API_KEY: "dev-only-change-me-api-key-0000000000" }),
        ),
      )[0]?.problem,
    ).toMatch(/development-only/);
    expect(
      problemsOf(parseEnvironment(productionEnv({ TENSHI_API_KEY: "a".repeat(40) })))[0]?.problem,
    ).toMatch(/not random/);
  });

  it("rejects session keys that are malformed, short, repeated, development or not random", () => {
    const good = randomBytes(32).toString("base64");
    const cases: [string, RegExp][] = [
      ["nokeyid", /needs an id/],
      ["v1:***", /not base64/],
      [`v1:${randomBytes(16).toString("base64")}`, /32 bytes/],
      [`v1:${good},v1:${randomBytes(32).toString("base64")}`, /repeated key id/],
      [`v1:${good},v2:${good}`, /same key twice/],
      [`v1:${Buffer.from("dev-only-".padEnd(32, "x")).toString("base64")}`, /development-only/],
      [`v1:${Buffer.alloc(32, 7).toString("base64")}`, /not random/],
    ];
    for (const [value, expected] of cases) {
      const result = parseEnvironment(productionEnv({ TENSHI_FRONTEND_SESSION_KEYS: value }));
      expect(
        problemsOf(result)
          .map((problem) => problem.problem)
          .join(" | "),
      ).toMatch(expected);
    }
  });

  it("rejects a session key that reuses the API key", () => {
    const apiKey = randomBytes(32).toString("base64");
    const result = parseEnvironment(
      productionEnv({ TENSHI_API_KEY: apiKey, TENSHI_FRONTEND_SESSION_KEYS: `v1:${apiKey}` }),
    );
    expect(problemsOf(result).some((problem) => /reuses/.test(problem.problem))).toBe(true);
  });

  it("requires https for the origin except on localhost, and only an origin", () => {
    expect(
      problemsOf(
        parseEnvironment(productionEnv({ TENSHI_FRONTEND_ORIGIN: "http://app.example.com" })),
      )[0]?.problem,
    ).toMatch(/https/);
    expect(
      parseEnvironment(productionEnv({ TENSHI_FRONTEND_ORIGIN: "http://localhost:3001" })).ok,
    ).toBe(true);
    expect(
      problemsOf(
        parseEnvironment(productionEnv({ TENSHI_FRONTEND_ORIGIN: "https://app.example.com/path" })),
      )[0]?.problem,
    ).toMatch(/without a path/);
    expect(
      problemsOf(parseEnvironment(productionEnv({ TENSHI_FRONTEND_ORIGIN: "not a url" })))[0]
        ?.problem,
    ).toMatch(/valid address/);
    expect(
      problemsOf(
        parseEnvironment(productionEnv({ TENSHI_FRONTEND_ORIGIN: "ftp://example.com" })),
      )[0]?.problem,
    ).toMatch(/http or https/);
  });

  it("validates the API address, timeout and log level", () => {
    expect(
      problemsOf(parseEnvironment(productionEnv({ TENSHI_API_URL: "ftp://x" })))[0]?.problem,
    ).toMatch(/http or https/);
    expect(
      problemsOf(parseEnvironment(productionEnv({ TENSHI_API_TIMEOUT_MS: "10" })))[0]?.name,
    ).toBe("TENSHI_API_TIMEOUT_MS");
    expect(
      problemsOf(parseEnvironment(productionEnv({ TENSHI_FRONTEND_LOG_LEVEL: "loud" })))[0]?.name,
    ).toBe("TENSHI_FRONTEND_LOG_LEVEL");
    const ok = parseEnvironment(
      productionEnv({
        TENSHI_API_URL: "https://api.example.com/",
        TENSHI_API_TIMEOUT_MS: "2500",
        TENSHI_FRONTEND_LOG_LEVEL: "debug",
      }),
    );
    expect(ok.ok && ok.config.apiUrl).toBe("https://api.example.com");
    expect(ok.ok && ok.config.apiTimeoutMs).toBe(2500);
    expect(ok.ok && ok.config.logLevel).toBe("debug");
  });

  it("gives the calls that pay a longer deadline than the backend waits for the provider", () => {
    const millis = (value?: string) =>
      parseEnvironment(
        productionEnv(value === undefined ? {} : { TENSHI_API_PAYMENT_TIMEOUT_MS: value }),
      );
    // 30 s by default: more than the 15 s the backend waits for a payment provider
    expect(millis().ok && millis()).toMatchObject({ config: { apiPaymentTimeoutMs: 30_000 } });
    expect(millis("45000").ok && millis("45000")).toMatchObject({
      config: { apiPaymentTimeoutMs: 45_000 },
    });
    for (const bad of ["10", "soon", "1.5", "999999"])
      expect(problemsOf(millis(bad))[0]?.name).toBe("TENSHI_API_PAYMENT_TIMEOUT_MS");
  });

  it("validates the trusted proxy hops", () => {
    const hops = (value: string) =>
      parseEnvironment(productionEnv({ TENSHI_FRONTEND_TRUSTED_PROXY_HOPS: value }));
    expect(hops("0").ok && hops("0")).toMatchObject({ config: { trustedProxyHops: 0 } });
    expect(hops("2").ok && hops("2")).toMatchObject({ config: { trustedProxyHops: 2 } });
    for (const bad of ["-1", "1.5", "many", "11"]) {
      expect(problemsOf(hops(bad))[0]?.name).toBe("TENSHI_FRONTEND_TRUSTED_PROXY_HOPS");
    }
  });

  it("validates the optional key shared with the backend for the visitor IP", () => {
    const key = (value?: string, extra: Record<string, string> = {}) =>
      parseEnvironment(
        productionEnv({
          ...(value === undefined ? {} : { TENSHI_FRONTEND_TRUSTED_PROXY_KEY: value }),
          ...extra,
        }),
      );
    expect(key().ok && key()).toMatchObject({ config: { trustedProxyKey: null } });
    const strong = "k3Jf9aQ2xZ7mLp0RtVb5NcYw8HdUe1GsK3Jf9aQ2xZ7mLp0RtVb5NcYw8HdUe1Gs";
    expect(key(strong).ok && key(strong)).toMatchObject({ config: { trustedProxyKey: strong } });
    for (const bad of ["short", "dev-only-proxy-key-0000000000000000000", "a".repeat(40)])
      expect(problemsOf(key(bad))[0]?.name).toBe("TENSHI_FRONTEND_TRUSTED_PROXY_KEY");
    const apiKey = "k3Jf9aQ2xZ7mLp0RtVb5NcYw8HdUe1GsAAAA9bC4dE";
    const reused = key(apiKey, { TENSHI_API_KEY: apiKey });
    expect(problemsOf(reused).map((entry) => entry.name)).toContain(
      "TENSHI_FRONTEND_TRUSTED_PROXY_KEY",
    );
    // A short key is fine outside production (a local development setup)
    expect(
      parseEnvironment(
        { ...productionEnv({ TENSHI_FRONTEND_TRUSTED_PROXY_KEY: "dev" }) },
        { production: false },
      ).ok,
    ).toBe(true);
  });

  it("validates how long the public price list is kept", () => {
    const seconds = (value?: string) =>
      parseEnvironment(
        productionEnv(
          value === undefined ? {} : { TENSHI_FRONTEND_PLANS_REVALIDATE_SECONDS: value },
        ),
      );
    expect(seconds().ok && seconds()).toMatchObject({ config: { plansRevalidateSeconds: 30 } });
    expect(seconds("1").ok && seconds("1")).toMatchObject({
      config: { plansRevalidateSeconds: 1 },
    });
    for (const bad of ["0", "3601", "1.5", "soon", "-5"]) {
      expect(problemsOf(seconds(bad))[0]?.name).toBe("TENSHI_FRONTEND_PLANS_REVALIDATE_SECONDS");
    }
  });

  it("validates how long the return page of a payment keeps asking", () => {
    const seconds = (value?: string) =>
      parseEnvironment(
        productionEnv(value === undefined ? {} : { TENSHI_FRONTEND_PAYMENT_WAIT_SECONDS: value }),
      );
    expect(seconds().ok && seconds()).toMatchObject({ config: { paymentWaitSeconds: 60 } });
    expect(seconds("3").ok && seconds("3")).toMatchObject({ config: { paymentWaitSeconds: 3 } });
    for (const bad of ["2", "601", "1.5", "long", "-5"]) {
      expect(problemsOf(seconds(bad))[0]?.name).toBe("TENSHI_FRONTEND_PAYMENT_WAIT_SECONDS");
    }
  });

  it("never puts a value in a message", () => {
    const secret = "dev-only-this-value-must-not-appear";
    const result = parseEnvironment(
      productionEnv({ TENSHI_API_KEY: secret, TENSHI_FRONTEND_SESSION_KEYS: `bad ${secret}` }),
    );
    expect(JSON.stringify(problemsOf(result))).not.toContain(secret);
  });
});

describe("parseEnvironment in development", () => {
  it("accepts development values but still needs the variables", () => {
    const env = {
      TENSHI_API_URL: "http://localhost:3000",
      TENSHI_API_KEY: "dev-only-short",
      TENSHI_FRONTEND_SESSION_KEYS: `v1:${Buffer.alloc(32, 1).toString("base64")}`,
      TENSHI_FRONTEND_ORIGIN: "http://localhost:3001",
    };
    const result = parseEnvironment(env);
    expect(result.ok && result.config.production).toBe(false);
    expect(result.ok && result.config.secureOrigin).toBe(false);
    expect(names(parseEnvironment({}))).toContain("TENSHI_API_KEY");
  });

  it("can be forced to the production rules", () => {
    const env = {
      TENSHI_API_URL: "http://localhost:3000",
      TENSHI_API_KEY: "dev-only-short",
      TENSHI_FRONTEND_SESSION_KEYS: `v1:${Buffer.alloc(32, 1).toString("base64")}`,
      TENSHI_FRONTEND_ORIGIN: "http://localhost:3001",
    };
    expect(parseEnvironment(env, { production: true }).ok).toBe(false);
  });
});

describe("helpers", () => {
  it("parseSessionKeys reads ids and keys", () => {
    const raw = `a:${randomBytes(32).toString("base64")}`;
    expect(parseSessionKeys(raw).keys[0]?.id).toBe("a");
    expect(parseSessionKeys("").problems).toHaveLength(1);
  });

  it("assertValidEnvironment throws with names only", () => {
    expect(() => assertValidEnvironment({ NODE_ENV: "production" })).toThrow(
      /TENSHI_API_KEY is missing/,
    );
    expect(assertValidEnvironment(productionEnv()).apiUrl).toBe("http://backend.internal:3000");
  });

  it("describeProblems writes one line per problem", () => {
    expect(
      describeProblems([
        { name: "A", problem: "is missing" },
        { name: "B", problem: "is short" },
      ]),
    ).toBe(" - A is missing\n - B is short");
  });
});

describe("TENSHI_FRONTEND_OAUTH_PROVIDERS", () => {
  const providers = (value: string | undefined) =>
    parseEnvironment(productionEnv({ TENSHI_FRONTEND_OAUTH_PROVIDERS: value }));
  it("is optional (no list) and reads a comma list once, in lowercase", () => {
    expect(providers(undefined)).toMatchObject({ config: { oauthProviders: null } });
    expect(providers("  ")).toMatchObject({ config: { oauthProviders: null } });
    expect(providers(" Google, github ,google, keycloak")).toMatchObject({
      config: { oauthProviders: ["google", "github", "keycloak"] },
    });
  });
  it("names the variable, never a value, when a name is not a valid provider name", () => {
    const result = providers("google,My Space");
    expect(!result.ok && result.problems[0]?.name).toBe("TENSHI_FRONTEND_OAUTH_PROVIDERS");
    expect(!result.ok && JSON.stringify(result.problems)).not.toContain("My Space");
    expect(providers("google,link").ok).toBe(false);
  });
});
