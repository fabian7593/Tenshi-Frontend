import { describe, expect, it } from "vitest";
import { runConfig } from "./config";
import { fakeIo } from "./helpers";
import { runInit } from "./init";
import { runLanding } from "./landing";

const CONFIG = "/project/tenshi-frontend-config.json";
const written = (store: Map<string, string>) =>
  JSON.parse(store.get(CONFIG) ?? "{}") as { BRAND?: unknown; LANDING?: Record<string, unknown> };

describe("landing", () => {
  it("turns it on, keeps the rest of the file and writes the words of each language", () => {
    const { io, store, out } = fakeIo({
      [CONFIG]: '{"BRAND":{"NAME":"Agenda"},"I18N":{"LOCALES":["en","es"]}}',
    });
    expect(runLanding(["--type=demo"], io)).toBe(0);
    expect(written(store)).toMatchObject({
      BRAND: { NAME: "Agenda" },
      LANDING: { ENABLED: true, TYPE: "demo" },
    });
    expect(store.has("/project/content/landing/es.json")).toBe(true);
    expect(store.has("/project/content/landing/ja.json")).toBe(false);
    expect(out.join("\n")).toContain("content/landing/en.json, content/landing/es.json");
    // They are still the sample: the check says it, and does not fail
    expect(runConfig(["check"], io)).toBe(0);
    expect(out.join("\n")).toContain("search engines skip the page");
  });

  it("never writes over the words of the project", () => {
    const { io, store } = fakeIo({ "/project/content/landing/en.json": "MINE" });
    expect(runLanding(["--type=ai"], io)).toBe(0);
    expect(store.get("/project/content/landing/en.json")).toBe("MINE");
  });

  it("starts another kind from its own sections, and keeps the picture", () => {
    const { io, store } = fakeIo({
      [CONFIG]:
        '{"LANDING":{"ENABLED":true,"TYPE":"ai","SECTIONS":["benefits"],"IMAGE":"/brand/x.png"}}',
    });
    expect(runLanding(["--type=demo"], io)).toBe(0);
    expect(written(store).LANDING).toEqual({ ENABLED: true, TYPE: "demo", IMAGE: "/brand/x.png" });
    expect(runLanding(["--hero=window", "--sections=steps, form"], io)).toBe(0);
    expect(written(store).LANDING).toMatchObject({
      TYPE: "demo",
      HERO: "window",
      SECTIONS: ["steps", "form"],
    });
  });

  it("turns it off and leaves the words where they are", () => {
    const { io, store } = fakeIo();
    runLanding(["--type=waitlist"], io);
    expect(runLanding(["--off"], io)).toBe(0);
    expect(written(store).LANDING).toMatchObject({ ENABLED: false, TYPE: "waitlist" });
    expect(store.has("/project/content/landing/en.json")).toBe(true);
  });

  it.each([
    [[], 2, "Usage"],
    [["--type=shop"], 2, 'Unknown type "shop"'],
    [["--type=demo", "--hero=big"], 2, 'Unknown opening "big"'],
    [["--type=demo", "--sections=form,clients"], 2, 'Unknown section "clients"'],
    [["--type=demo", "--sections=steps"], 1, 'needs "form"'],
  ])("changes nothing with %j", (argv, code, message) => {
    const { io, store, err } = fakeIo();
    expect(runLanding(argv, io)).toBe(code);
    expect(err.join("\n")).toContain(message);
    expect(store.size).toBe(0);
  });

  it("does not touch a configuration it cannot read", () => {
    expect(runLanding(["--off"], fakeIo({ [CONFIG]: "{" }).io)).toBe(1);
  });
});

describe("config check with a landing", () => {
  const on = (landing: string, files: Record<string, string> = {}) =>
    fakeIo({ [CONFIG]: `{"I18N":{"LOCALES":["en","es"]},"LANDING":${landing}}`, ...files });

  it("fails with a broken file of words, with the place and never the value", () => {
    const { io, err } = on('{"ENABLED":true}', {
      "/project/content/landing/en.json": '{"seo":{"title":"SECRET"}}',
    });
    expect(runConfig(["check"], io)).toBe(1);
    expect(err.join("\n")).toContain("content/landing/en.json: hero");
    expect(err.join("\n")).not.toContain("SECRET");
  });

  it("warns about a language without words and a section without them", () => {
    const text = JSON.stringify({
      seo: { title: "Agenda", description: "The week of the team." },
      hero: { title: "The week in one place" },
    });
    const { io, out } = on('{"ENABLED":true}', { "/project/content/landing/en.json": text });
    expect(runConfig(["check"], io)).toBe(0);
    expect(out.join("\n")).toContain("content/landing/en.json has no words for benefits");
    expect(out.join("\n")).toContain(
      "content/landing/es.json does not exist: the page is shown in en",
    );
  });

  it("says nothing when there is no landing", () => {
    const { io, out } = on('{"ENABLED":false}');
    expect(runConfig(["check"], io)).toBe(0);
    expect(out.join("\n")).not.toContain("landing");
  });
});

describe("init with a landing", () => {
  it("turns it on with the flag, with its words", async () => {
    const { io, store } = fakeIo();
    expect(await runInit(["--yes", "--landing=waitlist"], io)).toBe(0);
    expect(written(store).LANDING).toEqual({ ENABLED: true, TYPE: "waitlist" });
    expect(store.has("/project/content/landing/en.json")).toBe(true);
  });

  it("asks for it, and Enter means none", async () => {
    const questions: string[] = [];
    const ask = (question: string) => {
      questions.push(question);
      return Promise.resolve("");
    };
    const { io, store } = fakeIo({}, { ask });
    expect(await runInit([], io)).toBe(0);
    expect(questions.join("\n")).toContain("Public page before the sign-in");
    expect(written(store).LANDING).toBeUndefined();
  });

  it("refuses a kind that does not exist", async () => {
    const { io, err } = fakeIo();
    expect(await runInit(["--yes", "--landing=shop"], io)).toBe(1);
    expect(err.join("\n")).toContain("LANDING.TYPE");
  });
});
