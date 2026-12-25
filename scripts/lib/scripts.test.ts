import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  callsWithoutValues,
  checkCalls,
  checkMessages,
  compareLocales,
  flatten,
  messageFolders,
  placeholders,
  untranslatedTexts,
} from "./messages";
import {
  findLeaks,
  headerProblems,
  makeCanaries,
  secretValues,
  sourceMapProblems,
  staticAssets,
} from "./scan";

describe("messages", () => {
  it("flattens and finds ICU arguments", () => {
    expect([...flatten({ a: { b: "x", c: "y" }, d: "z" }).keys()]).toEqual(["a.b", "a.c", "d"]);
    expect(placeholders("Hi {name}, {count, plural, one {# item} other {# items}} {name}")).toEqual(
      ["count", "name"],
    );
    expect(placeholders("plain")).toEqual([]);
    // The text of an option is not an argument; an argument inside an option is
    expect(placeholders("{count, plural, one {person} other {people}}")).toEqual(["count"]);
    expect(
      placeholders("{on, select, true {Until {date, date, medium}} other {{who} stops it}}"),
    ).toEqual(["date", "on", "who"]);
  });

  it("compares languages: missing, empty and different arguments", () => {
    expect(compareLocales({ en: { a: "1", b: "Hi {n}" }, es: { a: "1", b: "Hola {n}" } })).toEqual(
      [],
    );
    const problems = compareLocales({
      en: { a: "1", b: "Hi {n}", c: "x" },
      es: { a: " ", b: "Hola {m}" },
    });
    expect(problems).toContain('es: empty text for "a"');
    expect(problems).toContain('es: "b" uses different arguments than the other languages');
    expect(problems).toContain('es: missing key "c"');
    expect(
      compareLocales({
        en: { a: "Read the <terms>terms</terms>", b: "<x>1</x>" },
        ja: { a: "<terms>規約</terms>を読む", b: "1" },
      }),
    ).toEqual(['ja: "b" uses different tags than the other languages']);
  });

  it("looks only at the languages that are on, and at what the app loads", () => {
    const root = mkdtempSync(join(tmpdir(), "tw-msg-"));
    try {
      const folder = join(root, "src", "features", "users", "messages");
      mkdirSync(folder, { recursive: true });
      mkdirSync(join(root, "src", "messages"), { recursive: true });
      for (const locale of ["en", "pt-BR"])
        writeFileSync(join(folder, `${locale}.json`), '{"users":{"t":"x"}}');
      // A language that is off may be behind
      writeFileSync(join(folder, "ja.json"), "{}");
      const loaders = join(root, "src", "messages", "features.ts");
      for (const locale of ["en", "pt-BR"])
        writeFileSync(join(root, "src", "messages", `${locale}.json`), "{}");
      writeFileSync(loaders, 'import("../features/users/messages/en.json")');
      expect(checkMessages(root, ["en", "pt-BR"])).toEqual([
        "src/messages/features.ts: does not load src/features/users/messages/pt-BR.json",
      ]);
      writeFileSync(loaders, "features/users/messages/en.json features/users/messages/pt-BR.json");
      expect(checkMessages(root, ["en", "pt-BR"])).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("lists what the generator left in English until it is translated", () => {
    const root = mkdtempSync(join(tmpdir(), "tw-msg-"));
    try {
      expect(untranslatedTexts(root, ["en", "es"])).toEqual([]);
      const folder = join(root, "src", "features", "thing", "messages");
      mkdirSync(folder, { recursive: true });
      mkdirSync(join(root, ".tenshi-frontend"));
      const keys = ["title", "columns.name", "gone"];
      writeFileSync(
        join(root, ".tenshi-frontend", "untranslated.json"),
        JSON.stringify({ thing: { es: keys, ja: keys, "zh-CN": keys }, removed: { es: keys } }),
      );
      const text = JSON.stringify({ thing: { title: "Thing", columns: { name: "Name" } } });
      writeFileSync(join(folder, "en.json"), text);
      writeFileSync(join(folder, "ja.json"), text);
      writeFileSync(join(folder, "es.json"), text.replace('"Thing"', '"Cosa"'));
      expect(untranslatedTexts(root, ["en", "es", "zh-CN"])).toEqual([
        "src/features/thing/messages/es.json: columns.name",
      ]);
      writeFileSync(
        join(folder, "es.json"),
        text.replace('"Thing"', '"Cosa"').replace('"Name"', '"Nombre"'),
      );
      expect(untranslatedTexts(root, ["en", "es"])).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("checks the folders of a project", () => {
    const root = mkdtempSync(join(tmpdir(), "tw-msg-"));
    try {
      mkdirSync(join(root, "src", "messages"), { recursive: true });
      mkdirSync(join(root, "src", "features", "users", "messages"), { recursive: true });
      mkdirSync(join(root, "src", "features", "empty"), { recursive: true });
      writeFileSync(join(root, "src", "features", "note.txt"), "x");
      writeFileSync(join(root, "src", "messages", "en.json"), '{"a":"1"}');
      writeFileSync(join(root, "src", "messages", "es.json"), '{"a":"1"}');
      writeFileSync(join(root, "src", "features", "users", "messages", "en.json"), '{"t":"x"}');
      expect(messageFolders(root)).toHaveLength(2);
      expect(checkMessages(root, ["en", "es"])).toEqual([
        "src/features/users/messages: missing es.json",
      ]);
      writeFileSync(join(root, "src", "features", "users", "messages", "es.json"), '{"t":"y"}');
      expect(checkMessages(root, ["en", "es"])).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("finds a call that leaves out the values of its text", () => {
    const texts = new Map([
      ["users.dialog.body", "Remove {name} from {company}?"],
      ["users.dialog.title", "Remove"],
      ["root", "Hi {name}"],
    ]);
    const source = [
      'const t = useTranslations("users.dialog");',
      't("title");',
      't("body");',
      't("body", { name, company });',
      'other("body");',
      'const g = await getTranslations({ locale, namespace: "users.dialog" });',
      'g("body");',
      "const r = useTranslations();",
      'r("root");',
      'const t = useTranslations("users");',
      't("dialog.title");',
    ].join("\n");
    expect(callsWithoutValues(source, texts)).toEqual([
      { line: 3, call: 't("body")', key: "users.dialog.body", missing: ["company", "name"] },
      { line: 7, call: 'g("body")', key: "users.dialog.body", missing: ["company", "name"] },
      { line: 9, call: 'r("root")', key: "root", missing: ["name"] },
    ]);
  });

  it("reports those calls with the file and the line", () => {
    const root = mkdtempSync(join(tmpdir(), "tw-msg-"));
    try {
      const feature = join(root, "src", "features", "users");
      mkdirSync(join(feature, "messages"), { recursive: true });
      writeFileSync(join(feature, "messages", "en.json"), '{"users":{"hi":"Hi {name}"}}');
      writeFileSync(join(feature, "messages", "es.json"), '{"users":{"hi":"Hola {name}"}}');
      writeFileSync(join(feature, "hi.tsx"), 'const t = useTranslations("users");\nt("hi");\n');
      writeFileSync(
        join(feature, "hi.test.tsx"),
        'const t = useTranslations("users");\nt("hi");\n',
      );
      expect(checkMessages(root, ["en", "es"])).toEqual([
        'src/features/users/hi.tsx:2: t("hi") leaves out {name} of "users.hi"',
      ]);
      expect(checkCalls(root, "fr")).toEqual([]);
      expect(checkMessages(root, [])).toEqual([]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it("works without a features folder", () => {
    const root = mkdtempSync(join(tmpdir(), "tw-msg-"));
    try {
      mkdirSync(join(root, "src", "messages"), { recursive: true });
      writeFileSync(join(root, "src", "messages", "en.json"), "{}");
      expect(messageFolders(root)).toHaveLength(1);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("secret scan helpers", () => {
  const canaries = makeCanaries(4567);

  it("makes valid production canaries", () => {
    expect(canaries.NODE_ENV).toBe("production");
    expect(canaries.TENSHI_FRONTEND_ORIGIN).toBe("http://localhost:4567");
    expect((canaries.TENSHI_API_KEY ?? "").length).toBeGreaterThanOrEqual(32);
    expect(makeCanaries(1).TENSHI_API_KEY).not.toBe(canaries.TENSHI_API_KEY);
  });

  it("lists the values to look for, including each key in base64 and hex", () => {
    const values = secretValues(canaries);
    expect(values.filter((entry) => entry.name === "TENSHI_FRONTEND_SESSION_KEYS")).toHaveLength(4);
    expect(secretValues({})).toEqual([]);
  });

  it("finds names and values and reports names only", () => {
    const apiKey = canaries.TENSHI_API_KEY;
    const leaks = findLeaks("a.js", `var a="TENSHI_FRONTEND_ORIGIN"; var b="${apiKey}"`, canaries);
    expect(leaks).toEqual([
      { file: "a.js", name: "TENSHI_FRONTEND_ORIGIN", kind: "name" },
      { file: "a.js", name: "TENSHI_API_KEY", kind: "value" },
    ]);
    expect(JSON.stringify(leaks)).not.toContain(apiKey);
    expect(findLeaks("b.js", "nothing here", canaries)).toEqual([]);
  });

  it("finds a session key by its hex form", () => {
    const first = secretValues(canaries).find(
      (entry) =>
        entry.name === "TENSHI_FRONTEND_SESSION_KEYS" && /^[0-9a-f]{64}$/.test(entry.value),
    );
    expect(
      findLeaks("a.js", first?.value ?? "", canaries).some(
        (leak) => leak.name === "TENSHI_FRONTEND_SESSION_KEYS",
      ),
    ).toBe(true);
  });

  it("flags source maps", () => {
    expect(sourceMapProblems("x.js.map", null)).toEqual(["x.js.map: source map published"]);
    expect(sourceMapProblems("x.js", "//# sourceMappingURL=x.js.map")).toEqual([
      "x.js: points to a source map",
    ]);
    expect(sourceMapProblems("x.js", "ok")).toEqual([]);
    expect(sourceMapProblems("x.woff2", null)).toEqual([]);
  });

  it("extracts the static assets of a page", () => {
    expect(
      staticAssets(
        '<script src="/_next/static/chunks/a.js?x=1"></script><link href="/_next/static/css/b.css"/><script src="/_next/static/chunks/a.js"></script><a href="/x">',
      ),
    ).toEqual(["/_next/static/chunks/a.js", "/_next/static/css/b.css"]);
  });

  it("checks the headers of an answer", () => {
    const headers = new Headers({
      "content-security-policy": "script-src 'nonce-abc123=='",
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "referrer-policy": "no-referrer",
      "permissions-policy": "camera=()",
      "cross-origin-opener-policy": "same-origin",
      "cross-origin-resource-policy": "same-origin",
    });
    expect(headerProblems(headers)).toEqual([]);
    headers.set("x-powered-by", "Next.js");
    headers.set("content-security-policy", "script-src 'self'");
    headers.delete("x-frame-options");
    expect(headerProblems(headers)).toEqual([
      "missing header x-frame-options",
      "x-powered-by is present",
      "the CSP has no nonce",
    ]);
    expect(headerProblems(new Headers())).toContain("the CSP has no nonce");
  });
});
