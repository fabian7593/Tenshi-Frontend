import { describe, expect, it } from "vitest";
import { fakeIo } from "./helpers";
import { buildConfig, readAnswers, runInit } from "./init";
import { parseArgs } from "./args";

/** The parts of the written JSON that the tests look at. */
interface Written {
  BRAND: { TEMPLATE?: string; COLORS: { DARK: { ACCENT: string } } };
  LAYOUT: unknown;
  FEATURES: unknown;
}

const capabilities = JSON.stringify({
  data: { registration: true, password_recovery: true, two_factor: false, news_emails: true },
});
const online = { fetchText: () => Promise.resolve(capabilities) };

describe("init", () => {
  it("writes a small JSON and .env.local from flags, without questions", async () => {
    const { io, store, out } = fakeIo({}, online);
    const code = await runInit(
      [
        "--yes",
        "--template=ink",
        "--mobile-navigation=drawer",
        "--accent=#22c55e",
        "--hide=REGISTRATION",
        "--backend=http://b.test",
      ],
      io,
    );
    expect(code).toBe(0);
    const config = JSON.parse(store.get("/project/tenshi-frontend-config.json") ?? "{}") as Written;
    expect(config.BRAND.TEMPLATE).toBe("ink");
    expect(config.LAYOUT).toEqual({ MOBILE_NAVIGATION: "drawer" });
    expect(config.FEATURES).toEqual({ REGISTRATION: false });
    expect(config.BRAND.COLORS.DARK.ACCENT).toBe("#22c55e");
    const env = store.get("/project/.env.local") ?? "";
    expect(env).toMatch(/^TENSHI_API_URL=http:\/\/b\.test$/m);
    expect(env).toMatch(/^TENSHI_FRONTEND_SESSION_KEYS=v1:[A-Za-z0-9+/]{43}=$/m);
    expect(env).toContain("TENSHI_FRONTEND_ORIGIN=http://localhost:3001");
    expect(env).not.toContain("TENSHI_API_KEY");
    const text = out.join("\n");
    expect(text).toContain("The backend offers: REGISTRATION, PASSWORD_RECOVERY, NEWS_PREFERENCES");
    expect(text).toContain("tenshi-frontend-config.json: valid");
    expect(text).toContain("TENSHI_API_KEY is not set");
  });

  it("takes the API key from stdin and never prints it", async () => {
    const secret = "k".repeat(40);
    const { io, store, out, err } = fakeIo(
      {},
      { ...online, readStdin: () => Promise.resolve(`${secret}\n`) },
    );
    expect(await runInit(["--yes", "--api-key-stdin"], io)).toBe(0);
    expect(store.get("/project/.env.local")).toContain(`TENSHI_API_KEY=${secret}`);
    expect([...out, ...err].join("\n")).not.toContain(secret);
  });

  it("asks what was not answered, and the key without showing it", async () => {
    const asked: { question: string; secret: boolean }[] = [];
    const replies = new Map<RegExp, string>([
      [/Name of the project/, "Acme"],
      [/Template/, "halo"],
      [/Mobile navigation/, "drawer"],
      [/API key/, "z".repeat(40)],
    ]);
    const { io, store, out } = fakeIo(
      {},
      {
        ...online,
        ask: (question, options) => {
          asked.push({ question, secret: options?.secret === true });
          for (const [pattern, reply] of replies)
            if (pattern.test(question)) return Promise.resolve(reply);
          return Promise.resolve("");
        },
      },
    );
    expect(await runInit([], io)).toBe(0);
    const config = JSON.parse(store.get("/project/tenshi-frontend-config.json") ?? "{}") as Written;
    expect(config.BRAND).toMatchObject({ NAME: "Acme", TEMPLATE: "halo" });
    expect(asked.find((item) => /API key/.test(item.question))?.secret).toBe(true);
    expect(asked.some((item) => /Template/.test(item.question) && item.secret)).toBe(false);
    expect(out.join("\n")).not.toContain("zzzz");
    expect(store.get("/project/.env.local")).toContain("TENSHI_API_KEY=");
  });

  it("refuses to overwrite without --force, and adds only the missing names to .env.local", async () => {
    const existing = {
      "/project/tenshi-frontend-config.json": "{}",
      "/project/.env.local": "TENSHI_API_KEY=already-there\nTENSHI_API_URL=http://x.test\n",
    };
    const first = fakeIo(existing, online);
    expect(await runInit(["--yes"], first.io)).toBe(1);
    expect(first.err.join("\n")).toContain("already exists");
    const forced = fakeIo(existing, online);
    expect(await runInit(["--yes", "--force"], forced.io)).toBe(0);
    const env = forced.store.get("/project/.env.local") ?? "";
    expect(env).toContain("TENSHI_API_KEY=already-there");
    expect(env.match(/TENSHI_API_URL=/g)).toHaveLength(1);
    expect(env).toContain("TENSHI_FRONTEND_SESSION_KEYS=v1:");
  });

  it("reads an answers file, and refuses one that holds a secret", async () => {
    const good = fakeIo({
      "/project/answers.json": '{"template":"ink","hide":["TWO_FACTOR"],"breadcrumb":false}',
    });
    expect(readAnswers(parseArgs(["--answers=answers.json"]), good.io)).toEqual({
      template: "ink",
      hide: ["TWO_FACTOR"],
      breadcrumb: false,
    });
    const bad = fakeIo({ "/project/answers.json": '{"apiKey":"abc"}' });
    expect(readAnswers(parseArgs(["--answers=answers.json"]), bad.io)).toContain(
      "must not hold secrets",
    );
    expect(await runInit(["--answers=answers.json"], bad.io)).toBe(2);
    expect(readAnswers(parseArgs(["--answers=missing.json"]), bad.io)).toContain("does not exist");
    const broken = fakeIo({ "/project/a.json": "{" });
    expect(readAnswers(parseArgs(["--answers=a.json"]), broken.io)).toContain("not valid JSON");
  });

  it("stops on answers that make an invalid configuration", async () => {
    const { io, err, store } = fakeIo({}, online);
    expect(await runInit(["--yes", "--template=nope"], io)).toBe(1);
    expect(err.join("\n")).toContain("BRAND.TEMPLATE");
    expect(store.has("/project/tenshi-frontend-config.json")).toBe(false);
  });

  it("builds only what differs from the defaults", () => {
    expect(buildConfig({ name: "Tenshi", template: "neon", breadcrumb: true })).toEqual({
      $schema: "./tenshi-frontend-config.schema.json",
    });
  });
});
