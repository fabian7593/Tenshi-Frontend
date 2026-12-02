import { afterEach, describe, expect, it, vi } from "vitest";
import { productionEnv } from "../test/helpers";
import { validateEnvironment } from "./instrumentation-node";

afterEach(() => {
  vi.unstubAllEnvs();
});

const exitMock = () => vi.fn<(code: number) => never>();

describe("validateEnvironment", () => {
  it("stops the start in production when a value is missing, printing the names only", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("TENSHI_API_KEY", "super-secret-but-short");
    vi.stubEnv("TENSHI_API_URL", "");
    const exit = exitMock();
    const print = vi.spyOn(console, "error").mockImplementation(() => undefined);
    validateEnvironment(exit);
    expect(exit).toHaveBeenCalledWith(1);
    const text = String(print.mock.calls[0]?.[0]);
    expect(text).toContain("TENSHI_API_KEY is shorter than 32 characters");
    expect(text).toContain("TENSHI_API_URL is missing");
    expect(text).not.toContain("super-secret-but-short");
  });

  it("passes with a valid production environment", () => {
    for (const [name, value] of Object.entries(productionEnv())) vi.stubEnv(name, value);
    const exit = exitMock();
    validateEnvironment(exit);
    expect(exit).not.toHaveBeenCalled();
  });

  it("does nothing at build time", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("TENSHI_API_KEY", "");
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    const exit = exitMock();
    validateEnvironment(exit);
    expect(exit).not.toHaveBeenCalled();
  });
});
