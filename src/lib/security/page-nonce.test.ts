import { describe, expect, it } from "vitest";
import { pageNonce } from "./page-nonce";

const ORIGIN = "http://localhost:3101";

const pageWith = (...scripts: { nonce: string; src?: string }[]) =>
  ({
    location: { origin: ORIGIN },
    scripts: scripts.map(({ nonce, src = "" }) => ({ nonce, src })),
  }) as unknown as Pick<Document, "scripts" | "location">;

describe("pageNonce", () => {
  it("takes the nonce of the first script that has one", () => {
    expect(pageNonce(pageWith({ nonce: "" }, { nonce: "abc123" }, { nonce: "other" }))).toBe(
      "abc123",
    );
    const loaded = { nonce: "abc123", src: `${ORIGIN}/_next/static/chunks/a.js` };
    expect(pageNonce(pageWith(loaded))).toBe("abc123");
  });

  it("skips a script of another address that an antivirus put first, with a nonce of its own", () => {
    const antivirus = { nonce: "4d03de52f2cb04fe", src: "http://ff.kis.example/main.js" };
    const ofThePage = { nonce: "AyHF6Tg+SBT6nl4v", src: `${ORIGIN}/_next/static/chunks/a.js` };
    expect(pageNonce(pageWith(antivirus, ofThePage))).toBe("AyHF6Tg+SBT6nl4v");
    // An address that only starts like the one of the page is another one
    expect(pageNonce(pageWith({ nonce: "x", src: `${ORIGIN}.evil.example/a.js` }))).toBeUndefined();
  });

  it("is undefined when no script has a nonce (a page without the policy)", () => {
    expect(pageNonce(pageWith({ nonce: "" }, { nonce: "" }))).toBeUndefined();
    expect(pageNonce(pageWith())).toBeUndefined();
  });

  it("is undefined on the server, where there is no document", () => {
    expect(pageNonce()).toBeUndefined();
  });
});
