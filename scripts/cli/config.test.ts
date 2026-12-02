import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkBackend, runConfig, schemaText } from "./config";
import { fakeIo } from "./helpers";

describe("config", () => {
  it("checks a valid file", () => {
    const { io, out } = fakeIo({
      "/project/tenshi-frontend-config.json": '{"BRAND":{"TEMPLATE":"halo"}}',
    });
    expect(runConfig(["check"], io)).toBe(0);
    expect(out.join("\n")).toContain("template halo");
  });

  it("works without a file (defaults)", () => {
    expect(runConfig(["check"], fakeIo().io)).toBe(0);
  });

  it("fails on a secret and never prints it", () => {
    const { io, err } = fakeIo({
      "/project/tenshi-frontend-config.json": '{"BRAND":{"NAME":"sk-abcdefghijklmnopqrstuvwxyz"}}',
    });
    expect(runConfig(["check"], io)).toBe(1);
    expect(err.join("\n")).toContain("BRAND.NAME");
    expect(err.join("\n")).not.toContain("sk-abc");
  });

  it("reads the file of the environment on top", () => {
    const { io, out } = fakeIo(
      {
        "/project/tenshi-frontend-config.json": "{}",
        "/project/tenshi-frontend-config.staging.json": '{"LAYOUT":{"MOBILE_NAVIGATION":"drawer"}}',
      },
      { env: { TENSHI_FRONTEND_ENV: "staging" } },
    );
    expect(runConfig(["check"], io)).toBe(0);
    expect(out.join("\n")).toContain("mobile navigation drawer");
  });

  it("shows the text color it picks on the accent and warns when a forced one fails AA", () => {
    const auto = fakeIo();
    expect(runConfig(["check"], auto.io)).toBe(0);
    expect(auto.out.join("\n")).toContain("text on the accent #000000 (auto");
    const forced = fakeIo({
      "/project/tenshi-frontend-config.json":
        '{"BRAND":{"COLORS":{"DARK":{"ON_ACCENT":"#ffffff"}}}}',
    });
    expect(runConfig(["check"], forced.io)).toBe(0);
    expect(forced.out.join("\n")).toContain("ON_ACCENT: fails WCAG AA");
  });

  it("fails when the palette has a pair under AA", () => {
    const css = readFileSync("src/styles/tokens.css", "utf8");
    const { io, err } = fakeIo({ "/project/src/styles/tokens.css": css });
    expect(runConfig(["check"], io)).toBe(0);
    expect(err.join("\n")).toBe("");
    const weak = fakeIo({
      "/project/tenshi-frontend-config.json":
        '{"BRAND":{"COLORS":{"DARK":{"TEXT":"#0a0a0a","BACKGROUND":"#000000","SURFACE":"#000000"}}}}',
      "/project/src/styles/tokens.css": css,
    });
    expect(runConfig(["check"], weak.io)).toBe(1);
    expect(weak.err.join("\n")).toContain("PROBLEM  dark: text on bg");
  });

  it("with --backend it warns about what the backend lacks, and never fails the check", async () => {
    const answer = JSON.stringify({
      data: { registration: false, two_factor: false, languages: ["en"] },
    });
    const { io, out } = fakeIo(
      { "/project/tenshi-frontend-config.json": '{"FEATURES":{"REGISTRATION":true}}' },
      {
        fetchText: (url) =>
          url === "http://b.test/app/capabilities"
            ? Promise.resolve(answer)
            : Promise.reject(new Error("x")),
      },
    );
    await checkBackend(["check", "--backend=http://b.test/"], io);
    const text = out.join("\n");
    expect(text).toContain("FEATURES.REGISTRATION: is true but the backend does not offer it");
    expect(text).toContain("I18N.LOCALES");

    const down = fakeIo();
    await checkBackend(["check", "--backend=http://b.test"], down.io);
    expect(down.out.join("\n")).toContain("did not answer GET /app/capabilities");
    const none = fakeIo();
    await checkBackend(["check", "--backend"], none.io);
    expect(none.out.join("\n")).toContain("needs an http(s) address");
    const quiet = fakeIo();
    await checkBackend(["check"], quiet.io);
    expect(quiet.out).toEqual([]);
    const fromFile = fakeIo(
      { "/project/.env.local": 'TENSHI_API_URL="http://b.test"\n' },
      { fetchText: () => Promise.resolve(answer) },
    );
    await checkBackend(["check", "--backend"], fromFile.io);
    expect(fromFile.out.join("\n")).toContain("backend: registration false");
  });

  it("reports broken JSON and writes and verifies the schema", () => {
    expect(runConfig(["check"], fakeIo({ "/project/tenshi-frontend-config.json": "{" }).io)).toBe(
      1,
    );
    const { io, store } = fakeIo();
    expect(runConfig(["schema", "--check"], io)).toBe(1);
    expect(runConfig(["schema"], io)).toBe(0);
    expect(store.get("/project/tenshi-frontend-config.schema.json")).toBe(schemaText());
    expect(runConfig(["schema", "--check"], io)).toBe(0);
    expect(runConfig(["nope"], io)).toBe(2);
  });
});
