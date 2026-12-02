import { afterEach, describe, expect, it, vi } from "vitest";
import { productionEnv } from "../../../test/helpers";
import { resetConfigForTests } from "../config/server";
import { resetTenshiForTests, tenshi } from "./server";

afterEach(() => {
  resetTenshiForTests();
  resetConfigForTests();
  vi.unstubAllEnvs();
});

describe("tenshi()", () => {
  it("builds one client from the configuration", () => {
    for (const [name, value] of Object.entries(productionEnv())) vi.stubEnv(name, value);
    const client = tenshi();
    expect(tenshi()).toBe(client);
  });
});
