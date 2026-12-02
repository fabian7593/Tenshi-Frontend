import { afterEach, describe, expect, it, vi } from "vitest";
import { productionEnv } from "../../../test/helpers";
import { getConfig, resetConfigForTests } from "./server";

afterEach(() => {
  resetConfigForTests();
  vi.unstubAllEnvs();
});

describe("getConfig", () => {
  it("validates the process environment once and caches it", () => {
    for (const [name, value] of Object.entries(productionEnv())) vi.stubEnv(name, value);
    const first = getConfig();
    vi.stubEnv("TENSHI_API_KEY", "");
    expect(getConfig()).toBe(first);
  });

  it("throws with the names of the problems", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("TENSHI_API_URL", "");
    expect(() => getConfig()).toThrow(/TENSHI_API_URL is missing/);
  });
});
