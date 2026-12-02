import { afterEach, describe, expect, it, vi } from "vitest";
import { productionEnv } from "../test/helpers";
import { register } from "./instrumentation";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("register", () => {
  it("does nothing on the edge runtime (it never loads the Node-only check)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("TENSHI_API_KEY", "");
    vi.stubEnv("NEXT_RUNTIME", "edge");
    const exit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);
    await register();
    expect(exit).not.toHaveBeenCalled();
  });

  it("runs the check on Node and stops the process on a bad production environment", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("TENSHI_API_KEY", "");
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const exit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);
    await register();
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("lets a valid environment through", async () => {
    for (const [name, value] of Object.entries(productionEnv())) vi.stubEnv(name, value);
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    const exit = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);
    await register();
    expect(exit).not.toHaveBeenCalled();
  });
});
