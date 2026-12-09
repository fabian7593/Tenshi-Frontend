import { describe, expect, it } from "vitest";
import { parseArgs, stringFlag, withNpmFlags } from "./args";
import { CHECK_STEPS, runCheck } from "./check";
import { runContract, normalizeOpenapi, sha256, generateTypes, type Generate } from "./contract";
import { nodeIsSupported, parseDotenv, runDoctor } from "./doctor";
import { fakeIo } from "./helpers";
import { main } from "./main";

const doc = {
  openapi: "3.1.0",
  info: { title: "T", version: "1.0.0" },
  paths: { "/ping": { get: { responses: { "200": { description: "ok" } } } } },
};
const docText = JSON.stringify(doc);
const fakeGenerate: Generate = (openapi) =>
  Promise.resolve(`types for ${Object.keys(openapi).join(",")}\n`);

describe("withNpmFlags", () => {
  it("puts back the flags that npm kept for itself (PowerShell drops the --)", () => {
    expect(withNpmFlags(["docs", "screenshots"], { npm_config_check: "true" })).toEqual([
      "docs",
      "screenshots",
      "--check",
    ]);
    expect(withNpmFlags(["generate"], { npm_config_dry_run: "true" })).toEqual([
      "generate",
      "--dry-run",
    ]);
  });

  it("does not repeat a flag, and does nothing when npm kept none", () => {
    expect(withNpmFlags(["map", "--check"], { npm_config_check: "true" })).toEqual([
      "map",
      "--check",
    ]);
    expect(withNpmFlags(["map"], {})).toEqual(["map"]);
    expect(withNpmFlags(["map"], { npm_config_check: "false" })).toEqual(["map"]);
  });
});

describe("parseArgs", () => {
  it("separates positionals and flags", () => {
    const args = parseArgs(["contract", "sync", "--check", "--from=../x=y"]);
    expect(args.positionals).toEqual(["contract", "sync"]);
    expect(args.flags).toEqual({ check: true, from: "../x=y" });
    expect(stringFlag(args, "from")).toBe("../x=y");
    expect(stringFlag(args, "check")).toBeUndefined();
    expect(stringFlag(args, "none")).toBeUndefined();
  });
});

describe("doctor", () => {
  const goodEnv = {
    TENSHI_API_URL: "http://localhost:3000",
    TENSHI_API_KEY: "dev-only-key",
    TENSHI_FRONTEND_SESSION_KEYS: `v1:${Buffer.alloc(32, 3).toString("base64")}`,
    TENSHI_FRONTEND_ORIGIN: "http://localhost:3001",
  };

  it("parses .env files", () => {
    expect(parseDotenv("# c\nA=1\nB = \"two words\"\n C='x'\nbad\n=nokey\nD=a=b\n")).toEqual({
      A: "1",
      B: "two words",
      C: "x",
      D: "a=b",
    });
  });

  it("knows the supported Node versions", () => {
    expect(nodeIsSupported("22.13.0")).toBe(true);
    expect(nodeIsSupported("v22.12.9")).toBe(false);
    expect(nodeIsSupported("24.0.0")).toBe(true);
    expect(nodeIsSupported("20.19.0")).toBe(false);
  });

  it("prints names and verdicts and never a value", () => {
    const { io, out } = fakeIo({}, { env: goodEnv });
    expect(runDoctor([], io)).toBe(0);
    const text = out.join("\n");
    expect(text).toContain("OK       TENSHI_API_KEY");
    expect(text).toContain("default  TENSHI_API_TIMEOUT_MS");
    expect(text).toContain("Result: ready");
    for (const value of Object.values(goodEnv)) expect(text).not.toContain(value);
  });

  it("reads .env.local and lets the environment win", () => {
    const { io, out } = fakeIo(
      {
        "/project/.env.local":
          "TENSHI_API_URL=http://localhost:3000\nTENSHI_API_KEY=file-secret-value\n",
      },
      { env: { ...goodEnv, TENSHI_API_KEY: "env-secret-value" } },
    );
    expect(runDoctor([], io)).toBe(0);
    expect(out.join("\n")).toContain("Read .env.local");
    expect(out.join("\n")).not.toContain("secret-value");
  });

  it("reports problems by name with the production rules and fails", () => {
    const { io, out } = fakeIo({ "/project/contract/VERSION": "2.0.0\n" }, { env: goodEnv });
    expect(runDoctor(["--production"], io)).toBe(1);
    const text = out.join("\n");
    expect(text).toContain("PROBLEM  TENSHI_API_KEY");
    expect(text).toContain("Contract: backend 2.0.0");
    expect(text).not.toContain("dev-only-key");
  });

  it("fails on an old Node and on a missing environment", () => {
    const { io, out } = fakeIo({}, { nodeVersion: "20.0.0", env: { NODE_ENV: "production" } });
    expect(runDoctor([], io)).toBe(1);
    expect(out.join("\n")).toContain("PROBLEM (needs 22.13 or newer)");
    expect(out.join("\n")).toContain("Contract: not synced yet");
  });
});

describe("contract", () => {
  const folder = (version = "2.0.0") => ({
    "/backend/openapi.json": docText,
    "/backend/package.json": JSON.stringify({ version }),
  });

  it("normalizes and refuses other documents", () => {
    expect(normalizeOpenapi(docText).text).toBe(`${JSON.stringify(doc, null, 2)}\n`);
    expect(() => normalizeOpenapi("[]")).toThrow(/not an OpenAPI/);
    expect(() => normalizeOpenapi("null")).toThrow(/not an OpenAPI/);
    expect(sha256("a")).toHaveLength(64);
  });

  it("generates real types with the pinned library", async () => {
    const types = await generateTypes(doc);
    expect(types.startsWith("/* eslint-disable */")).toBe(true);
    expect(types).toContain("/ping");
    expect(await generateTypes(doc)).toBe(types);
  });

  it("syncs from a folder: openapi.json, types and VERSION", async () => {
    const { io, store, out } = fakeIo(folder("2.1.0"));
    expect(await runContract(["sync", "--from=/backend"], io, fakeGenerate)).toBe(0);
    expect(store.get("/project/contract/VERSION")).toBe("2.1.0\n");
    expect(store.get("/project/contract/openapi.json")).toBe(`${JSON.stringify(doc, null, 2)}\n`);
    expect(store.get("/project/contract/types.generated.ts")).toContain("types for openapi");
    expect(out[0]).toContain("backend 2.1.0");
  });

  it("syncs from a url, with the version of the document", async () => {
    const withVersion = JSON.stringify({
      ...doc,
      info: { ...doc.info, "x-tenshi-version": "2.3.4" },
    });
    const { io, store } = fakeIo({}, { fetchText: () => Promise.resolve(withVersion) });
    expect(
      await runContract(["sync", "--url=http://localhost:3000/openapi.json"], io, fakeGenerate),
    ).toBe(0);
    expect(store.get("/project/contract/VERSION")).toBe("2.3.4\n");
    const plain = fakeIo(
      {},
      { fetchText: () => Promise.resolve(JSON.stringify({ ...doc, info: { version: "3.0.1" } })) },
    );
    expect(
      await runContract(
        ["sync", "--url=https://api.example.com/openapi.json"],
        plain.io,
        fakeGenerate,
      ),
    ).toBe(0);
    expect(plain.store.get("/project/contract/VERSION")).toBe("3.0.1\n");
  });

  it("refuses bad sources and reports it", async () => {
    const cases: [string[], Record<string, string>, RegExp][] = [
      [["sync", "--from=/backend", "--url=http://x"], {}, /not both/],
      [["sync", "--from=/nowhere"], {}, /not found/],
      [["sync", "--from=/backend"], { "/backend/openapi.json": docText }, /backend version/],
      [
        ["sync", "--from=/backend"],
        { "/backend/openapi.json": docText, "/backend/package.json": "{bad" },
        /backend version/,
      ],
      [
        ["sync", "--from=/backend"],
        { "/backend/openapi.json": "[]", "/backend/package.json": '{"version":"1.0.0"}' },
        /not an OpenAPI/,
      ],
      [["sync", "--url=ftp://x"], {}, /http or https/],
      [["sync", "--url=http://x"], {}, /no network/],
    ];
    for (const [argv, files, expected] of cases) {
      const { io, err } = fakeIo(files);
      expect(await runContract(argv, io, fakeGenerate)).toBe(1);
      expect(err.join("\n")).toMatch(expected);
    }
  });

  it("explains how to use it", async () => {
    const wrong = fakeIo();
    expect(await runContract(["other"], wrong.io, fakeGenerate)).toBe(2);
    expect(wrong.err[0]).toContain("Usage");
    const noSource = fakeIo({
      "/project/contract/openapi.json": docText,
      "/project/contract/VERSION": "1.0.0\n",
    });
    expect(await runContract(["sync"], noSource.io, fakeGenerate)).toBe(2);
    const nothing = fakeIo();
    expect(await runContract(["sync", "--check"], nothing.io, fakeGenerate)).toBe(1);
    expect(nothing.err[0]).toContain("does not exist");
  });

  it("checks that the committed contract is up to date, and says what is old", async () => {
    const ready = fakeIo(folder());
    await runContract(["sync", "--from=/backend"], ready.io, fakeGenerate);
    expect(await runContract(["sync", "--check"], ready.io, fakeGenerate)).toBe(0);
    expect(await runContract(["sync", "--check", "--from=/backend"], ready.io, fakeGenerate)).toBe(
      0,
    );

    ready.store.set("/project/contract/types.generated.ts", "old");
    expect(await runContract(["sync", "--check"], ready.io, fakeGenerate)).toBe(1);
    expect(ready.err.at(-1)).toContain("types.generated.ts");

    ready.store.set("/backend/openapi.json", JSON.stringify({ ...doc, paths: {} }));
    expect(await runContract(["sync", "--check", "--from=/backend"], ready.io, fakeGenerate)).toBe(
      1,
    );
    expect(ready.err.at(-1)).toContain("openapi.json");

    ready.store.set("/backend/package.json", '{"version":"9.9.9"}');
    ready.store.set("/backend/openapi.json", docText);
    ready.store.set(
      "/project/contract/types.generated.ts",
      `types for ${Object.keys(doc).join(",")}\n`,
    );
    expect(await runContract(["sync", "--check", "--from=/backend"], ready.io, fakeGenerate)).toBe(
      1,
    );
    expect(ready.err.at(-1)).toContain("VERSION");

    const noVersion = fakeIo({ "/project/contract/openapi.json": docText });
    expect(await runContract(["sync", "--check"], noVersion.io, fakeGenerate)).toBe(1);
    expect(noVersion.err[0]).toContain("VERSION");
    const noFile = fakeIo({ "/project/contract/VERSION": "1.0.0\n" });
    expect(await runContract(["sync", "--check", `--from=/missing`], noFile.io, fakeGenerate)).toBe(
      1,
    );
  });

  it("reports an unreadable error", async () => {
    const { io, err } = fakeIo(folder(), { files: undefined as never });
    expect(
      await runContract(["sync", "--from=/backend"], io, () => Promise.reject(new Error("boom"))),
    ).toBe(1);
    expect(err.at(-1)).toBeDefined();
  });
});

describe("check", () => {
  it("runs every step in order and passes", () => {
    const { io, npmCalls, out } = fakeIo();
    expect(runCheck([], io)).toBe(0);
    expect(npmCalls).toEqual(CHECK_STEPS.map((step) => [...step.npm]));
    expect(out.at(-1)).toBe("check passed");
  });

  it("stops at the first failure, or goes on with --keep-going", () => {
    const failing = (names: string[]) => {
      const { io, npmCalls, err } = fakeIo();
      io.runNpm = (args) => {
        npmCalls.push([...args]);
        return names.includes(args.at(-1) ?? "") ? 1 : 0;
      };
      return { io, npmCalls, err };
    };
    const stop = failing(["lint"]);
    expect(runCheck([], stop.io)).toBe(1);
    expect(stop.npmCalls.map((call) => call.at(-1))).toEqual([
      "--audit-level=high",
      "licenses",
      "typecheck",
      "lint",
    ]);
    const keep = failing(["lint", "typecheck"]);
    expect(runCheck(["--keep-going"], keep.io)).toBe(1);
    expect(keep.err[0]).toContain("typecheck, lint");
    expect(keep.npmCalls).toHaveLength(CHECK_STEPS.length);
  });
});

describe("main", () => {
  it("routes the commands", async () => {
    const doctor = fakeIo({}, { env: {} });
    expect(await main(["doctor"], doctor.io)).toBe(1);
    const check = fakeIo();
    expect(await main(["check"], check.io)).toBe(0);
    const contract = fakeIo();
    expect(await main(["contract"], contract.io)).toBe(2);
  });

  it("answers with the usage when generate has no module or screen", async () => {
    for (const args of [
      ["generate", "feature"],
      ["generate", "screen"],
    ]) {
      const { io, err } = fakeIo();
      expect(await main(args, io)).toBe(2);
      expect(err[0]).toContain("Usage: generate");
    }
  });

  it("prints help and rejects unknown commands", async () => {
    const none = fakeIo();
    expect(await main([], none.io)).toBe(2);
    expect(none.out[0]).toContain("npm run tf");
    const help = fakeIo();
    expect(await main(["help"], help.io)).toBe(0);
    const unknown = fakeIo();
    expect(await main(["nope"], unknown.io)).toBe(2);
    expect(unknown.err[0]).toContain('Unknown command "nope"');
  });
});
