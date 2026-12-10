import { afterEach, describe, expect, it, vi } from "vitest";
import { productionEnv } from "../../../test/helpers";
import { resetConfigForTests } from "../config/server";
import { NEED_COOKIE } from "../need";
import { resetTenshiForTests, tenshi } from "./server";

const cookieSet = vi.fn();
let cookiesFail = false;
vi.mock("next/headers", () => ({
  cookies: () =>
    cookiesFail
      ? Promise.reject(new Error("outside a request"))
      : Promise.resolve({ set: cookieSet }),
}));

afterEach(() => {
  resetTenshiForTests();
  resetConfigForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  cookiesFail = false;
});

const stubBackend = (status: number, data: unknown, headers: Record<string, string> = {}) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify({ status: { http_code: status }, data }), {
          status,
          headers: { "content-type": "application/json", ...headers },
        }),
      ),
    ),
  );
  for (const [name, value] of Object.entries(productionEnv())) vi.stubEnv(name, value);
};

describe("tenshi()", () => {
  it("builds one client from the configuration", () => {
    for (const [name, value] of Object.entries(productionEnv())) vi.stubEnv(name, value);
    const client = tenshi();
    expect(tenshi()).toBe(client);
  });

  it("leaves a note for the browser when a call comes back 402 (any screen, one place)", async () => {
    stubBackend(402, {
      reason: "insufficient_credits",
      action: "report.export",
      credits: 5,
      available: 2,
    });
    const result = await tenshi().request({ path: "/ai/chat" });
    expect(result.ok).toBe(false);
    expect(cookieSet).toHaveBeenCalledWith(
      NEED_COOKIE,
      "credits~5~2",
      expect.objectContaining({ path: "/", httpOnly: false, sameSite: "lax" }),
    );
  });

  it("leaves nothing for other refusals, and survives a place that cannot write cookies", async () => {
    stubBackend(404, null);
    await tenshi().request({ path: "/x" });
    expect(cookieSet).not.toHaveBeenCalled();

    resetTenshiForTests();
    cookiesFail = true;
    stubBackend(429, { reason: "quota_exceeded" }, { "retry-after": "60" });
    const result = await tenshi().request({ path: "/x" });
    expect(!result.ok && result.error.kind === "http" && result.error.status).toBe(429);
  });
});
