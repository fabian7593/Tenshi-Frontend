import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { SOURCE_ROUTE_CEILING } from "../features/ai/sources-rules";
import { LOGO_ROUTE_CEILING } from "../features/branding/rules";
import { PROXY_BODY_LIMIT } from "./body-limit";

/** A file a route takes in one piece is never cut by the proxy on the way (Next keeps 10 MB unless told). */
describe("the body the proxy lets through", () => {
  it("is larger than the largest file a route takes, with its form", () => {
    expect(PROXY_BODY_LIMIT).toBeGreaterThan(SOURCE_ROUTE_CEILING + 64 * 1024);
    expect(PROXY_BODY_LIMIT).toBeGreaterThan(LOGO_ROUTE_CEILING + 64 * 1024);
    expect(PROXY_BODY_LIMIT).toBeGreaterThan(10 * 1024 * 1024);
  });

  it("is the one next.config gives Next", () => {
    const config = fs.readFileSync(path.resolve(__dirname, "../../next.config.ts"), "utf8");
    expect(config).toContain("proxyClientMaxBodySize: PROXY_BODY_LIMIT");
  });
});
