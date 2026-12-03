import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildMap, renderMapMd } from "./map";
import { addScreenMessages, planScreen } from "./screen";
import { envValue, runRoles } from "./roles";
import type { CliIo } from "./io";

const root = process.cwd();

describe("map", () => {
  const map = buildMap(root);

  it("lists the features with routes, permissions and tests", () => {
    const audit = map.find((f) => f.name === "audit");
    expect(audit?.routes).toContain("/platform/audit");
    expect(audit?.permissions).toContain("audit.get_all");
    expect(audit?.operations).toContain("GET /audit");
  });

  it("is up to date: run `npm run tf -- map` after adding a feature, a route or a test", () => {
    const read = (name: string) =>
      existsSync(join(root, ".tenshi-frontend", name))
        ? readFileSync(join(root, ".tenshi-frontend", name), "utf8").replace(/\r\n/g, "\n")
        : null;
    expect(read("map.json")).toBe(JSON.stringify(map, null, 2) + "\n");
    expect(read("map.md")).toBe(renderMapMd(map));
  });
});

describe("generate screen", () => {
  it("plans a screen and a route, never overwriting", () => {
    const files = planScreen("thing", "report", "dashboard", "platform");
    expect(files.map((f) => f.path)).toEqual([
      "src/features/thing/screens/report.tsx",
      "src/app/(shell)/platform/thing/report/page.tsx",
    ]);
    expect(files.every((f) => !f.overwrite)).toBe(true);
  });

  it("adds the messages of the screen once", () => {
    const text = JSON.stringify({ thing: { title: "Thing" } });
    const once = addScreenMessages(text, "thing", "report", "es");
    expect(JSON.parse(once)).toMatchObject({ thing: { report: { title: "Report" } } });
    expect(addScreenMessages(once, "thing", "report", "es")).toBe(once);
  });
});

describe("roles", () => {
  it("reads values from an env file", () => {
    expect(envValue('A=1\nTENSHI_API_URL="http://x"\n', "TENSHI_API_URL")).toBe("http://x");
  });

  it("writes the roles of the backend and prints no secret", async () => {
    const written: Record<string, string> = {};
    const out: string[] = [];
    const io = {
      cwd: "/w",
      env: {
        TENSHI_API_URL: "http://b",
        TENSHI_DEV_ADMIN_EMAIL: "a@example.com",
        TENSHI_DEV_ADMIN_PASSWORD: "secret-value",
      },
      out: (l: string) => out.push(l),
      err: (l: string) => out.push(l),
      files: {
        read: () => null,
        write: (p: string, c: string) => (written[p] = c),
        exists: () => false,
        join: (...p: string[]) => p.join("/"),
      },
    } as unknown as CliIo;
    const fake = (url: string): Promise<Response> => {
      const body = url.endsWith("/auth/login")
        ? { data: { access_token: "t" } }
        : url.includes("/roles?")
          ? { data: [{ code: "admin", name: "Admin" }] }
          : { data: { permissions: [{ key: "audit.get_all" }] } };
      return Promise.resolve(new Response(JSON.stringify(body)));
    };
    expect(await runRoles(io, fake)).toBe(0);
    expect(JSON.parse(written["/w/.tenshi-frontend/roles.json"] ?? "{}")).toEqual({
      roles: [{ name: "admin", permissions: ["audit.get_all"] }],
    });
    expect(out.join("\n")).not.toContain("secret-value");
  });
});
