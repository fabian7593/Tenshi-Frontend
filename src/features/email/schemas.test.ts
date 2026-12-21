import { describe, expect, it } from "vitest";
import { readAnnouncementDraft } from "./schemas";

const LANGUAGES = ["en", "es"];
const text = (subject: string, body: string) => ({ subject, body });

describe("an announcement draft", () => {
  it("keeps the languages written, trimmed, and drops the empty ones", () => {
    expect(
      readAnnouncementDraft(
        {
          kind: "everyone",
          ids: ["left-over"],
          texts: { en: text(" News ", " Reports by week. "), es: text("", "") },
        },
        LANGUAGES,
      ),
    ).toEqual({
      ok: true,
      body: {
        audience: { kind: "everyone", ids: [] },
        texts: { en: { subject: "News", body: "Reports by week." } },
      },
    });
  });

  it("ignores a language that is not offered", () => {
    expect(
      readAnnouncementDraft(
        { kind: "everyone", ids: [], texts: { ja: text("a", "b") } },
        LANGUAGES,
      ),
    ).toEqual({ ok: false, problem: "noText" });
  });

  it("asks for both the subject and the message of a language", () => {
    expect(
      readAnnouncementDraft(
        { kind: "everyone", ids: [], texts: { en: text("News", " ") } },
        LANGUAGES,
      ),
    ).toEqual({ ok: false, problem: "halfText" });
  });

  it("plans and companies need one chosen, without repeats", () => {
    const texts = { en: text("News", "Body") };
    expect(readAnnouncementDraft({ kind: "plans", ids: [], texts }, LANGUAGES)).toEqual({
      ok: false,
      problem: "noAudience",
    });
    const read = readAnnouncementDraft(
      { kind: "companies", ids: ["a", "a", "b"], texts },
      LANGUAGES,
    );
    expect(read.ok && read.body.audience).toEqual({ kind: "companies", ids: ["a", "b"] });
  });

  it("refuses anything else", () => {
    expect(readAnnouncementDraft(null, LANGUAGES)).toEqual({ ok: false, problem: "invalid" });
    expect(readAnnouncementDraft({ kind: "nobody", ids: [], texts: {} }, LANGUAGES)).toEqual({
      ok: false,
      problem: "invalid",
    });
    expect(
      readAnnouncementDraft(
        { kind: "everyone", ids: [], texts: { en: text("x".repeat(151), "b") } },
        LANGUAGES,
      ),
    ).toEqual({ ok: false, problem: "invalid" });
  });
});
