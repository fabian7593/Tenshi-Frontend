import { describe, expect, it, vi } from "vitest";
import { DEFAULT_LOCALE, LOCALES } from "@/lib/i18n/locale";
import type { LandingWords } from "./words";

vi.mock("next-intl/server", () => ({ getLocale: () => Promise.resolve("en") }));
vi.mock("./request", () => ({ showsLanding: () => Promise.resolve(false) }));
const { landingMetadata, landingPageMetadata } = await import("./metadata");
const { pickMessages } = await import("./messages");

const words = (over: Partial<LandingWords> = {}): LandingWords => ({
  texts: { seo: { title: "Plan the week", description: "One calendar." }, hero: { title: "h" } },
  language: "es",
  isSample: false,
  languages: LOCALES,
  ...over,
});
const site = { origin: "https://app.example.com", name: "Agenda", image: undefined };

describe("what search engines and shared links read", () => {
  it("announces an address per language, and the root for the default one", () => {
    const { alternates, robots, title, openGraph } = landingMetadata(words(), site);
    expect(title).toEqual({ absolute: "Plan the week" });
    expect(alternates?.canonical).toBe("/es");
    expect(alternates?.languages).toMatchObject({
      [DEFAULT_LOCALE]: "/",
      es: "/es",
      "pt-BR": "/pt-BR",
      "x-default": "/",
    });
    expect(robots).toEqual({ index: true, follow: true });
    expect(openGraph).toMatchObject({ url: "/es", siteName: "Agenda" });
    expect(JSON.stringify(openGraph)).toContain("pt_BR");
  });

  it("keeps the samples out of the search engines: they are not the words of this SaaS", () => {
    expect(landingMetadata(words({ isSample: true }), site).robots).toEqual({
      index: false,
      follow: false,
    });
  });

  it("announces no other language when the words are in one", () => {
    const { alternates } = landingMetadata(words({ languages: ["es"] }), site);
    expect(alternates?.languages).toBeUndefined();
  });

  it("shares the picture of the project, large, when there is one", () => {
    const { twitter } = landingMetadata(words(), { ...site, image: "/brand/share.png" });
    expect(twitter).toMatchObject({ card: "summary_large_image" });
  });

  it("says nothing when the address only redirects", async () => {
    await expect(landingPageMetadata()).resolves.toEqual({});
  });
});

describe("the texts the landing sends to the browser", () => {
  it("are only the branches it needs", () => {
    const all = { ui: { close: "x" }, billing: { card: { a: "1" }, admin: { b: "2" } }, users: {} };
    expect(pickMessages(all, ["ui", "billing.card", "leads.form"])).toEqual({
      ui: { close: "x" },
      billing: { card: { a: "1" } },
    });
  });
});
