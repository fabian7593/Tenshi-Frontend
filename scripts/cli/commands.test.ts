import { mkdirSync, mkdtempSync, readFileSync, existsSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { fakeIo } from "./helpers";
import { main } from "./main";
import { runGenerate } from "./generate";
import { runGenerateScreen } from "./screen";
import { buildMap, runMap } from "./map";
import { runRoles } from "./roles";
import type { CliIo } from "./io";

// Everything these tests write goes to a temporary directory of the system.
const temps: string[] = [];
const tempDir = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "tf-cli-"));
  temps.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of temps.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** A CliIo on the real file system (join is the platform one), rooted at a temp folder. */
function diskIo(cwd: string, extra: Partial<CliIo> = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const io: CliIo = {
    out: (l) => out.push(l),
    err: (l) => err.push(l),
    cwd,
    env: {},
    nodeVersion: "22.22.3",
    files: {
      read: (p) => (existsSync(p) ? readFileSync(p, "utf8") : null),
      write: (p, c) => {
        mkdirSync(dirname(p), { recursive: true });
        writeFileSync(p, c);
      },
      exists: (p) => existsSync(p),
      join: (...parts) => join(...parts),
    },
    fetchText: () => Promise.reject(new Error("no network in tests")),
    runNpm: () => 0,
    ...extra,
  };
  return { io, out, err };
}
const put = (root: string, rel: string, content: string): void => {
  const full = join(root, rel);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
};
const get = (root: string, rel: string): string => readFileSync(join(root, rel), "utf8");

const openapi = {
  paths: {
    "/Thing/get_all": {
      get: {
        tags: ["thing"],
        "x-permission": "thing.get_all",
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: { properties: { data: { items: { $ref: "#/components/schemas/Thing" } } } },
              },
            },
          },
        },
      },
    },
    "/Thing/add": {
      post: {
        tags: ["thing"],
        "x-permission": "thing.create",
        requestBody: {
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/ThingInput" } },
          },
        },
      },
    },
    "/Orphan/delete": { delete: { tags: ["orphan"], "x-permission": "orphan.delete" } },
  },
  components: {
    schemas: {
      Thing: {
        properties: {
          id: { type: "integer" },
          name: { type: "string" },
          note: { type: ["string", "null"] },
        },
      },
      ThingInput: {
        properties: {
          name: { type: "string", maxLength: 50 },
          code: {
            type: "string",
            maxLength: 50,
            description:
              "Unique key of the thing, used by the system and by every integration that refers to it.",
            example: "WELCOME",
          },
        },
      },
    },
  },
};

const NAV = 'import { a } from "./a/nav";\n\nexport const allNav = [...aNav];\n';
const MSGS = "  en: [\n    x,\n  ],\n  es: [\n    y,\n  ],\n";

function project(): string {
  const root = tempDir();
  put(root, "contract/openapi.json", JSON.stringify(openapi));
  put(root, "src/features/navigation.ts", NAV);
  put(root, "src/messages/features.ts", MSGS);
  return root;
}

describe("generate feature (command)", () => {
  it("prints the usage and exits 2 without `feature <module>`", async () => {
    for (const argv of [[], ["screen"], ["feature"]]) {
      const { io, err } = fakeIo();
      expect(await runGenerate(argv, io)).toBe(2);
      expect(err.join("\n")).toContain("Usage: generate feature <module or table>");
    }
  });

  it("fails when the contract is missing", async () => {
    const { io, err } = fakeIo();
    expect(await runGenerate(["feature", "thing"], io)).toBe(1);
    expect(err.join("\n")).toContain("contract/openapi.json is missing");
  });

  it("fails when the spec file does not exist", async () => {
    const { io, err } = fakeIo({ "/project/contract/openapi.json": JSON.stringify(openapi) });
    expect(await runGenerate(["feature", "thing", "--spec=nope.json"], io)).toBe(1);
    expect(err.join("\n")).toContain("Spec file not found: nope.json");
  });

  it("fails with the names of the contract when nothing is called like that", async () => {
    const { io, err } = fakeIo({ "/project/contract/openapi.json": JSON.stringify(openapi) });
    expect(await runGenerate(["feature", "ghost"], io)).toBe(1);
    expect(err.join("\n")).toContain('Nothing is called "ghost" in contract/openapi.json');
  });

  it("refuses an invalid --kind or --area with code 2 and writes nothing", async () => {
    const { io, err, store } = fakeIo({
      "/project/contract/openapi.json": JSON.stringify(openapi),
    });
    const before = store.size;
    expect(await runGenerate(["feature", "thing", "--kind=bogus"], io)).toBe(2);
    expect(await runGenerate(["feature", "thing", "--area=moon"], io)).toBe(2);
    expect(err).toEqual(["Invalid --kind or --area.", "Invalid --kind or --area."]);
    expect(store.size).toBe(before);
  });

  it("takes the icon of the menu by its name, and says the names when there is none like that", async () => {
    const files = {
      "/project/contract/openapi.json": JSON.stringify(openapi),
      "/project/src/components/shell/icons.tsx":
        "const icons: Record<string, LucideIcon> = {\n  home: Home,\n  // yours\n  paw: PawPrint,\n};\n",
    };
    const wrong = fakeIo(files);
    expect(await runGenerate(["feature", "thing", "--icon=dragon", "--defaults"], wrong.io)).toBe(
      2,
    );
    expect(wrong.err).toEqual(['There is no icon called "dragon". Choose one: home, paw.']);
    const right = fakeIo(files);
    expect(await runGenerate(["feature", "thing", "--icon=paw", "--defaults"], right.io)).toBe(0);
    expect(right.store.get("/project/src/features/thing/nav.generated.ts")).toContain(
      'icon: "paw"',
    );
    expect(
      JSON.parse(right.store.get("/project/.tenshi-frontend/specs/thing.json") ?? ""),
    ).toMatchObject({ icon: "paw" });
  });

  it("reports a feature that cannot be planned (no list operation)", async () => {
    const { io, err } = fakeIo({ "/project/contract/openapi.json": JSON.stringify(openapi) });
    expect(await runGenerate(["feature", "orphan"], io)).toBe(1);
    expect(err.length).toBe(1);
    expect(err[0]).not.toBe("");
  });

  it("writes the files, the spec and the registrations, then skips what exists", async () => {
    const root = project();
    const first = diskIo(root);
    expect(await runGenerate(["feature", "thing", "--kind=crud", "--area=app"], first.io)).toBe(0);
    expect(existsSync(join(root, "src/features/thing/schemas.generated.ts"))).toBe(true);
    expect(existsSync(join(root, "src/app/(shell)/app/thing/page.tsx"))).toBe(true);
    const spec = JSON.parse(get(root, ".tenshi-frontend/specs/thing.json")) as Record<
      string,
      unknown
    >;
    expect(spec).toMatchObject({ module: "thing", kind: "crud", area: "app" });
    expect(get(root, "src/features/navigation.ts")).toContain("...thingNav]");
    expect(get(root, "src/messages/features.ts")).toContain("thing/messages/es.json");
    const text = first.out.join("\n");
    expect(text).toContain("create  src/features/thing/schemas.generated.ts");
    expect(text).toContain("register  src/features/navigation.ts");
    expect(text).toContain("translate by hand");
    expect(text).toContain("es.json, pt-BR.json, zh-CN.json, ja.json");
    const marks = JSON.parse(get(root, ".tenshi-frontend/untranslated.json")) as {
      thing: Record<string, string[]>;
    };
    expect(Object.keys(marks.thing)).toEqual(["es", "pt-BR", "zh-CN", "ja"]);
    expect(marks.thing.ja).toContain("title");

    // Hand-written files are never overwritten; generated ones are.
    writeFileSync(join(root, "src/features/thing/index.ts"), "// mine\n");
    const second = diskIo(root);
    expect(await runGenerate(["feature", "thing", "--kind=crud", "--area=app"], second.io)).toBe(0);
    const again = second.out.join("\n");
    expect(again).toContain("skip (exists)  src/features/thing/index.ts");
    expect(again).toContain("overwrite  src/features/thing/schemas.generated.ts");
    expect(again).not.toContain("register");
    expect(again).not.toContain("translate by hand");
    expect(get(root, "src/features/thing/index.ts")).toBe("// mine\n");
  });

  it("writes the texts only in the languages of the project, and English", async () => {
    const root = project();
    put(
      root,
      "tenshi-frontend-config.json",
      JSON.stringify({ I18N: { DEFAULT_LOCALE: "es", LOCALES: ["es", "ja"] } }),
    );
    expect(await runGenerate(["feature", "thing", "--defaults"], diskIo(root).io)).toBe(0);
    const written = ["en", "es", "pt-BR", "zh-CN", "ja"].filter((locale) =>
      existsSync(join(root, `src/features/thing/messages/${locale}.json`)),
    );
    expect(written).toEqual(["en", "es", "ja"]);
    // Another language later: the same command writes what is missing and leaves the rest as it is
    put(
      root,
      "tenshi-frontend-config.json",
      JSON.stringify({ I18N: { LOCALES: ["en", "es", "zh-CN", "ja"] } }),
    );
    put(root, "src/features/thing/messages/es.json", '{"thing":{"title":"Cosas"}}');
    expect(await runGenerate(["feature", "thing", "--defaults"], diskIo(root).io)).toBe(0);
    expect(existsSync(join(root, "src/features/thing/messages/zh-CN.json"))).toBe(true);
    expect(get(root, "src/features/thing/messages/es.json")).toContain("Cosas");
    const marks = JSON.parse(get(root, ".tenshi-frontend/untranslated.json")) as {
      thing: Record<string, string[]>;
    };
    expect(Object.keys(marks.thing).sort()).toEqual(["es", "ja", "zh-CN"]);
  });

  it("with --dry-run only prints", async () => {
    const root = project();
    const { io, out } = diskIo(root);
    expect(await runGenerate(["feature", "thing", "--dry-run"], io)).toBe(0);
    expect(out.every((l) => l.startsWith("[dry-run] ") || l.startsWith("  translate"))).toBe(true);
    expect(out.join("\n")).toContain("[dry-run] register  src/features/navigation.ts");
    expect(existsSync(join(root, "src/features"))).toBe(true);
    expect(existsSync(join(root, "src/features/thing"))).toBe(false);
    expect(get(root, "src/features/navigation.ts")).toBe(NAV);
  });

  it("reads the feature from a spec file", async () => {
    const root = project();
    put(root, "my-spec.json", JSON.stringify({ module: "thing", kind: "detail", area: "org" }));
    const { io, out } = diskIo(root);
    expect(await runGenerate(["feature", "thing", "--spec=my-spec.json"], io)).toBe(0);
    expect(out.join("\n")).toContain("create  src/app/(shell)/org/thing/page.tsx");
    expect(JSON.parse(get(root, ".tenshi-frontend/specs/thing.json"))).toMatchObject({
      area: "org",
      kind: "detail",
    });
  });

  it("asks the questions and shows the roles that hold each permission", async () => {
    const root = project();
    put(
      root,
      ".tenshi-frontend/roles.json",
      JSON.stringify({ roles: [{ name: "admin", permissions: ["thing.get_all"] }] }),
    );
    const asked: string[] = [];
    const answers = ["crud", "GET /Thing/get_all, POST /Thing/add", "org", "id, name"];
    const { io, out } = diskIo(root, {
      ask: (q) => {
        asked.push(q);
        return Promise.resolve(answers.shift() ?? "");
      },
    });
    expect(await runGenerate(["feature", "thing"], io)).toBe(0);
    expect(asked.length).toBe(4);
    const text = out.join("\n");
    expect(text).toContain("thing.get_all  [admin]");
    expect(text).toContain("thing.create  [no role]");
    expect(JSON.parse(get(root, ".tenshi-frontend/specs/thing.json"))).toMatchObject({
      kind: "crud",
      area: "org",
      operations: ["GET /Thing/get_all", "POST /Thing/add"],
      list: { columns: ["id", "name"] },
    });
  });

  it("asks without roles.json (hint to run `tf roles`) and falls back to the defaults", async () => {
    const root = project();
    const asked: string[] = [];
    const { io, out } = diskIo(root, {
      ask: (q) => {
        asked.push(q);
        return Promise.resolve("");
      },
    });
    expect(await runGenerate(["feature", "thing"], io)).toBe(0);
    expect(out.join("\n")).toContain("Run `tf roles`");
    // kind empty -> asks operations too, then area and columns
    expect(asked.length).toBe(4);
    expect(JSON.parse(get(root, ".tenshi-frontend/specs/thing.json"))).toEqual({
      module: "thing",
      kind: "read-only",
      area: "platform",
    });
  });

  it("does not ask for kind and area given as flags, nor operations for read-only", async () => {
    const root = project();
    const asked: string[] = [];
    const { io } = diskIo(root, {
      ask: (q) => {
        asked.push(q);
        return Promise.resolve("");
      },
    });
    expect(await runGenerate(["feature", "thing", "--kind=detail", "--area=app"], io)).toBe(0);
    expect(asked).toEqual(["Columns of the list, comma separated [first five]: "]);
  });

  it("does not ask with --defaults", async () => {
    const root = project();
    const { io } = diskIo(root, {
      ask: () => Promise.reject(new Error("must not ask")),
    });
    expect(await runGenerate(["feature", "thing", "--defaults"], io)).toBe(0);
  });
});

describe("generate screen (command)", () => {
  const withFeature = () =>
    fakeIo({
      "/project/src/features/thing": "",
      "/project/src/features/thing/messages/en.json": JSON.stringify({ thing: { title: "Thing" } }),
      "/project/src/features/thing/messages/es.json": JSON.stringify({ thing: { title: "Cosa" } }),
    });

  it("prints the usage and exits 2 on bad arguments", () => {
    for (const argv of [[], ["thing"], ["thing/Bad_Name"], ["thing/report", "--kind=bogus"]]) {
      const { io, err } = withFeature();
      expect(runGenerateScreen(argv, io)).toBe(2);
      expect(err[0]).toContain("Usage: generate screen <module>/<name> --kind=list|detail");
    }
  });

  it("fails when the feature does not exist", () => {
    const { io, err, store } = fakeIo();
    expect(runGenerateScreen(["ghost/report"], io)).toBe(1);
    expect(err[0]).toContain('The feature "ghost" does not exist');
    expect(store.size).toBe(0);
  });

  it("creates the screen and the route with the area of the saved spec, and adds the messages", () => {
    const { io, out, store } = withFeature();
    store.set("/project/.tenshi-frontend/specs/thing.json", JSON.stringify({ area: "org" }));
    expect(runGenerateScreen(["thing/report", "--kind=dashboard"], io)).toBe(0);
    expect(store.get("/project/src/features/thing/screens/report.tsx")).toContain(
      "numbers and charts",
    );
    expect(store.has("/project/src/app/(shell)/org/thing/report/page.tsx")).toBe(true);
    expect(
      JSON.parse(store.get("/project/src/features/thing/messages/es.json") ?? "{}"),
    ).toMatchObject({
      thing: { report: { title: "Report", description: "Lo de report en thing." } },
    });
    expect(
      JSON.parse(store.get("/project/src/features/thing/messages/en.json") ?? "{}"),
    ).toMatchObject({
      thing: { report: { description: "The report of thing." } },
    });
    expect(out.join("\n")).toContain("add messages  src/features/thing/messages/en.json");
    // The name of the screen is in English in the other languages until somebody translates it
    expect(JSON.parse(store.get("/project/.tenshi-frontend/untranslated.json") ?? "{}")).toEqual({
      thing: { es: ["report.title"] },
    });
  });

  it("takes a --kind without value as the default list screen", () => {
    const { io, store } = withFeature();
    expect(runGenerateScreen(["thing/report", "--kind"], io)).toBe(0);
    expect(store.get("/project/src/features/thing/screens/report.tsx")).toContain(
      "the list of report",
    );
  });

  it("uses --area over the spec, defaults to platform and lists to `list`", () => {
    const { io, store } = withFeature();
    expect(runGenerateScreen(["thing/a", "--area=app"], io)).toBe(0);
    expect(runGenerateScreen(["thing/b"], io)).toBe(0);
    expect(store.has("/project/src/app/(shell)/app/thing/a/page.tsx")).toBe(true);
    expect(store.has("/project/src/app/(shell)/platform/thing/b/page.tsx")).toBe(true);
    expect(store.get("/project/src/features/thing/screens/b.tsx")).toContain("the list of b");
  });

  it("skips existing files and messages already there", () => {
    const { io, out, store } = withFeature();
    expect(runGenerateScreen(["thing/report"], io)).toBe(0);
    store.set("/project/src/features/thing/screens/report.tsx", "// mine\n");
    out.length = 0;
    expect(runGenerateScreen(["thing/report"], io)).toBe(0);
    expect(out.join("\n")).toContain("skip (exists)  src/features/thing/screens/report.tsx");
    expect(out.join("\n")).not.toContain("add messages");
    expect(store.get("/project/src/features/thing/screens/report.tsx")).toBe("// mine\n");
  });

  it("with --dry-run writes nothing", () => {
    const { io, out, store } = withFeature();
    const before = new Map(store);
    expect(runGenerateScreen(["thing/report", "--dry-run"], io)).toBe(0);
    expect(store).toEqual(before);
    expect(out.every((l) => l.startsWith("[dry-run] "))).toBe(true);
  });

  it("works without messages files", () => {
    const { io, store } = fakeIo({ "/project/src/features/thing": "" });
    expect(runGenerateScreen(["thing/report", "--kind=form"], io)).toBe(0);
    expect(store.get("/project/src/features/thing/screens/report.tsx")).toContain("Server Action");
  });
});

describe("map (command)", () => {
  function web(): string {
    const root = tempDir();
    put(
      root,
      "src/features/alpha/nav.generated.ts",
      'export const n = [{ requires: { anyOf: ["alpha.read", "alpha.write"] } }];\n',
    );
    put(
      root,
      "src/features/alpha/nav.ts",
      'export const m = [{ requires: { anyOf: ["alpha.extra"] } }];\n',
    );
    put(
      root,
      "src/features/alpha/screens/x.tsx",
      'if (can(ctx, "alpha.delete")) {}\nif (can(a.b, "alpha.x")) {}\n',
    );
    put(
      root,
      "src/features/alpha/dal/alpha.ts",
      [
        'a({ method: "POST", path: "/alpha/add" });',
        'authed(session, "DELETE", "/alpha/delete");',
        'b({ path: "/alpha/list" });',
        'c({ method: "GET", path: "/alpha/one" });',
      ].join("\n"),
    );
    put(root, "src/features/alpha/dal/alpha.test.ts", 'x({ path: "/never/listed" });\n');
    put(root, "src/features/alpha/alpha.test.tsx", "// test\n");
    put(root, "src/features/beta/index.ts", "export {};\n");
    put(root, "src/features/notes.txt", "not a directory\n");
    put(root, "src/app/(shell)/platform/alpha/page.tsx", 'import { P } from "@/features/alpha";\n');
    put(
      root,
      "src/app/(shell)/platform/alpha/[id]/page.tsx",
      'import { D } from "@/features/alpha/x";\n',
    );
    put(
      root,
      "src/app/(shell)/platform/other/page.tsx",
      'import { O } from "@/features/alphabet";\n',
    );
    return root;
  }

  it("reads routes, permissions, operations and tests of each feature", () => {
    const map = buildMap(web());
    expect(map.map((f) => f.name)).toEqual(["alpha", "beta"]);
    const alpha = map[0];
    expect(alpha?.routes).toEqual(["/platform/alpha", "/platform/alpha/[id]"]);
    expect(alpha?.permissions).toEqual([
      "alpha.delete",
      "alpha.extra",
      "alpha.read",
      "alpha.write",
      "alpha.x",
    ]);
    expect(alpha?.operations).toEqual([
      "DELETE /alpha/delete",
      "GET /alpha/list",
      "GET /alpha/one",
      "POST /alpha/add",
    ]);
    expect(alpha?.tests).toEqual(["alpha/alpha.test.tsx", "alpha/dal/alpha.test.ts"]);
    expect(map[1]).toEqual({
      name: "beta",
      routes: [],
      permissions: [],
      operations: [],
      tests: [],
    });
  });

  it("writes map.json and map.md, then --check passes, and fails when they are old", () => {
    const root = web();
    const written = diskIo(root);
    expect(runMap([], written.io)).toBe(0);
    expect(written.out).toEqual([
      "wrote .tenshi-frontend/map.json",
      "wrote .tenshi-frontend/map.md",
    ]);
    const md = get(root, ".tenshi-frontend/map.md");
    expect(md).toContain("| alpha | /platform/alpha<br>/platform/alpha/[id] |");
    expect(md).toContain("| beta | - | - | - | 0 |");

    const ok = diskIo(root);
    expect(runMap(["--check"], ok.io)).toBe(0);
    expect(ok.err).toEqual([]);

    writeFileSync(join(root, ".tenshi-frontend/map.md"), "old\n");
    rmSync(join(root, ".tenshi-frontend/map.json"));
    const bad = diskIo(root);
    expect(runMap(["--check"], bad.io)).toBe(1);
    expect(bad.err).toEqual([
      ".tenshi-frontend/map.json is old: run `npm run tf -- map`.",
      ".tenshi-frontend/map.md is old: run `npm run tf -- map`.",
    ]);
    expect(get(root, ".tenshi-frontend/map.md")).toBe("old\n");
  });

  it("accepts files written with Windows line endings in --check", () => {
    const root = web();
    expect(runMap([], diskIo(root).io)).toBe(0);
    for (const name of ["map.json", "map.md"]) {
      const file = join(root, ".tenshi-frontend", name);
      writeFileSync(file, readFileSync(file, "utf8").replace(/\n/g, "\r\n"));
    }
    // The files on disk are CRLF but the in-memory comparison reads them as is: --check must still compare content.
    const { io } = diskIo(root, {
      files: {
        read: (p) => {
          const text = existsSync(p) ? readFileSync(p, "utf8") : null;
          return text === null ? null : text.replace(/\r\n/g, "\n");
        },
        write: () => undefined,
        exists: existsSync,
        join,
      },
    });
    expect(runMap(["--check"], io)).toBe(0);
  });

  it("works with a project that has no app folder", () => {
    const root = tempDir();
    put(root, "src/features/solo/index.ts", "export {};\n");
    expect(buildMap(root)).toEqual([
      { name: "solo", routes: [], permissions: [], operations: [], tests: [] },
    ]);
  });
});

describe("roles (command)", () => {
  const baseEnv = {
    TENSHI_API_URL: "http://backend/",
    TENSHI_DEV_ADMIN_EMAIL: "dev@example.test",
    TENSHI_DEV_ADMIN_PASSWORD: "pw-never-printed",
  };
  const reply = (body: unknown): Promise<Response> =>
    Promise.resolve(new Response(JSON.stringify(body)));

  it("names the missing variables, only names", async () => {
    const { io, err } = fakeIo({}, { env: { TENSHI_API_URL: "http://x" } });
    expect(await runRoles(io)).toBe(1);
    expect(err).toEqual([
      "Missing in .env.local or the environment: TENSHI_DEV_ADMIN_EMAIL, TENSHI_DEV_ADMIN_PASSWORD.",
    ]);
  });

  it("treats empty values as missing and reads .env.local", async () => {
    const { io, err } = fakeIo(
      { "/project/.env.local": "TENSHI_API_URL=\nTENSHI_DEV_ADMIN_EMAIL=a@b.c\n" },
      { env: { TENSHI_DEV_ADMIN_PASSWORD: "p" } },
    );
    expect(await runRoles(io)).toBe(1);
    expect(err[0]).toBe("Missing in .env.local or the environment: TENSHI_API_URL.");
  });

  it("signs in with .env.local values, sends the api key and sorts the roles and permissions", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const { io, out, store } = fakeIo(
      {
        "/project/.env.local": `TENSHI_API_URL=http://backend//\nTENSHI_DEV_ADMIN_EMAIL=dev@example.test\nTENSHI_DEV_ADMIN_PASSWORD=pw-never-printed\nTENSHI_API_KEY=key-1\n`,
      },
      {},
    );
    const fetcher = (url: string, init: RequestInit): Promise<Response> => {
      calls.push({ url, init });
      if (url.endsWith("/auth/login")) return reply({ data: { access_token: "tok" } });
      if (url.includes("/roles?")) {
        return reply({
          data: [
            { code: "zeta", name: "Z" },
            { code: "alpha b", name: "A" },
          ],
        });
      }
      if (url.endsWith("/roles/zeta")) {
        return reply({ data: { permissions: [{ key: "b.read" }, { key: "a.read" }] } });
      }
      return reply({ data: {} });
    };
    expect(await runRoles(io, fetcher)).toBe(0);
    expect(calls[0]?.url).toBe("http://backend/auth/login");
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      email: "dev@example.test",
      password: "pw-never-printed",
    });
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers["x-api-key"]).toBe("key-1");
    expect(headers.authorization).toBeUndefined();
    const listHeaders = calls[1]?.init.headers as Record<string, string>;
    expect(listHeaders.authorization).toBe("Bearer tok");
    expect(calls.map((c) => c.url)).toContain("http://backend/roles/alpha%20b");
    expect(JSON.parse(store.get("/project/.tenshi-frontend/roles.json") ?? "{}")).toEqual({
      roles: [
        { name: "alpha b", permissions: [] },
        { name: "zeta", permissions: ["a.read", "b.read"] },
      ],
    });
    expect(out).toEqual(["Wrote .tenshi-frontend/roles.json with 2 roles."]);
  });

  it("fails when the login gives no token (wrong password or second factor)", async () => {
    const { io, err, store } = fakeIo({}, { env: baseEnv });
    expect(await runRoles(io, () => reply({ error: "no" }))).toBe(1);
    expect(err[0]).toContain("could not sign in");
    expect(store.size).toBe(0);
    const again = fakeIo({}, { env: baseEnv });
    expect(await runRoles(again.io, () => Promise.resolve(new Response("not json")))).toBe(1);
    expect(again.err[0]).toContain("could not sign in");
  });

  it("writes an empty list when the backend lists no roles or answers garbage", async () => {
    const { io, out, store } = fakeIo({}, { env: baseEnv });
    const fetcher = (url: string): Promise<Response> =>
      url.endsWith("/auth/login")
        ? reply({ data: { access_token: "t" } })
        : Promise.resolve(new Response("garbage"));
    expect(await runRoles(io, fetcher)).toBe(0);
    expect(JSON.parse(store.get("/project/.tenshi-frontend/roles.json") ?? "{}")).toEqual({
      roles: [],
    });
    expect(out[0]).toContain("with 0 roles");
  });

  it("says the backend could not be reached when the request throws", async () => {
    const { io, err } = fakeIo({}, { env: baseEnv });
    expect(await runRoles(io, () => Promise.reject(new Error("ECONNREFUSED")))).toBe(1);
    expect(err).toEqual(["The development backend could not be reached."]);
    expect(err.join("")).not.toContain("pw-never-printed");
  });

  it("uses the global fetch by default", async () => {
    const { io, err } = fakeIo({}, { env: { ...baseEnv, TENSHI_API_URL: "http://127.0.0.1:1" } });
    expect(await runRoles(io)).toBe(1);
    expect(err[0]).toBe("The development backend could not be reached.");
  });
});

describe("main (dispatch)", () => {
  it("prints the help with code 2 when there is no command, 0 for help", async () => {
    const none = fakeIo();
    expect(await main([], none.io)).toBe(2);
    expect(none.out[0]).toContain("Tenshi Frontend CLI");
    const help = fakeIo();
    expect(await main(["help"], help.io)).toBe(0);
    expect(help.out[0]).toContain("generate screen <module>/<name>");
  });

  it("rejects an unknown command with code 2 and the help", async () => {
    const { io, out, err } = fakeIo();
    expect(await main(["frobnicate"], io)).toBe(2);
    expect(err).toEqual(['Unknown command "frobnicate".']);
    expect(out[0]).toContain("Tenshi Frontend CLI");
  });

  it("routes `generate screen` to the screen command and `generate feature` to the generator", async () => {
    const screen = fakeIo({ "/project/src/features/thing": "" });
    expect(await main(["generate", "screen", "thing/report"], screen.io)).toBe(0);
    expect(screen.store.has("/project/src/features/thing/screens/report.tsx")).toBe(true);
    const feature = fakeIo();
    expect(await main(["generate", "feature", "thing"], feature.io)).toBe(1);
    expect(feature.err[0]).toContain("contract/openapi.json is missing");
  });

  it("routes map, roles, docs, contract and check", async () => {
    const roles = fakeIo();
    expect(await main(["roles"], roles.io)).toBe(1);
    expect(roles.err[0]).toContain("Missing in .env.local");

    const root = tempDir();
    put(root, "src/features/solo/index.ts", "export {};\n");
    const map = diskIo(root);
    expect(await main(["map"], map.io)).toBe(0);
    expect(existsSync(join(root, ".tenshi-frontend/map.json"))).toBe(true);

    const contract = fakeIo();
    expect(await main(["contract"], contract.io)).not.toBe(0);
    const docs = fakeIo();
    expect(await main(["docs"], docs.io)).not.toBe(0);
  });

  it("runs the backend check after `config check` and not for `config schema`", async () => {
    const withBackend = fakeIo({}, { env: {} });
    const code = await main(["config", "check", "--backend"], withBackend.io);
    expect(code).toBe(0);
    expect(withBackend.out.join("\n")).toContain("--backend needs an http(s) address");
    const plain = fakeIo({}, { env: {} });
    expect(await main(["config", "check"], plain.io)).toBe(0);
    expect(plain.out.join("\n")).not.toContain("--backend");
  });
});
