import { describe, expect, it } from "vitest";
import {
  bodyOf,
  colorOf,
  embedOriginOf,
  HOSTED,
  hostedLinkOf,
  isPublicKey,
  keyOfPath,
  normalizeOrigin,
  snippetOf,
  textOn,
  usedPercent,
  visitorLanguageOf,
  type ChatSettings,
} from "./rules";

const KEY = "cc_Q2hhdEZvckN1c3RvbWVyc0V4YW1wbGUx";

describe("normalizeOrigin (the same rule as the backend)", () => {
  it("keeps only the origin of a website, in lower case", () => {
    expect(normalizeOrigin("https://Shop.Example.com/menu?x=1")).toBe("https://shop.example.com");
    expect(normalizeOrigin("www.example.com")).toBe("https://www.example.com");
    expect(normalizeOrigin(" https://example.com:8443 ")).toBe("https://example.com:8443");
  });

  it("takes http only on this computer", () => {
    expect(normalizeOrigin("http://localhost:3000")).toBe("http://localhost:3000");
    expect(normalizeOrigin("http://127.0.0.1:4999")).toBe("http://127.0.0.1:4999");
    expect(normalizeOrigin("http://example.com")).toBeNull();
  });

  it("refuses what is not one website", () => {
    for (const value of [
      "",
      "not a website",
      "https://*.example.com",
      "https://user:pass@example.com",
      "ftp://example.com",
      "https://intranet",
      "javascript:alert(1)",
    ])
      expect(normalizeOrigin(value)).toBeNull();
  });
});

describe("keys, colors and the lines of the install", () => {
  it("reads a key only from /c/<key>", () => {
    expect(isPublicKey(KEY)).toBe(true);
    expect(isPublicKey("cc_short")).toBe(false);
    expect(isPublicKey(42)).toBe(false);
    expect(keyOfPath(`/c/${KEY}`)).toBe(KEY);
    expect(keyOfPath("/c/widget.js")).toBeNull();
    expect(keyOfPath(`/x/${KEY}`)).toBeNull();
    expect(keyOfPath(`/c/${KEY}/more`)).toBeNull();
  });

  it("writes the line to paste and the link of the page", () => {
    expect(snippetOf("https://app.example.com", KEY)).toBe(
      `<script src="https://app.example.com/c/widget.js" data-key="${KEY}" async></script>`,
    );
    expect(hostedLinkOf("https://app.example.com", KEY)).toBe(`https://app.example.com/c/${KEY}`);
  });

  it("takes #rrggbb colors and writes black or white on them", () => {
    expect(colorOf(" #0F766E ")).toBe("#0f766e");
    expect(colorOf("red")).toBeNull();
    expect(colorOf(null)).toBeNull();
    expect(textOn("#ffffff")).toBe("#000000");
    expect(textOn("#facc15")).toBe("#000000");
    expect(textOn("#0f766e")).toBe("#ffffff");
    expect(textOn("#000000")).toBe("#ffffff");
    expect(textOn("wrong")).toBe("#ffffff");
  });
});

describe("embedOriginOf (where a page of a visitor was opened)", () => {
  const origins = ["https://shop.example.com"];
  it("inside a frame: the website the script said, only when listed", () => {
    expect(
      embedOriginOf({
        destination: "iframe",
        asked: "https://shop.example.com",
        origins,
        hostedPage: true,
      }),
    ).toBe("https://shop.example.com");
    expect(
      embedOriginOf({
        destination: "iframe",
        asked: "https://evil.example.net",
        origins,
        hostedPage: true,
      }),
    ).toBeNull();
    expect(
      embedOriginOf({ destination: "iframe", asked: null, origins, hostedPage: true }),
    ).toBeNull();
  });

  it("opened by itself: the page of the company, when it allows it", () => {
    // The address cannot pretend to be a website: outside a frame it is always the page of its own
    expect(
      embedOriginOf({
        destination: "document",
        asked: "https://shop.example.com",
        origins,
        hostedPage: true,
      }),
    ).toBe(HOSTED);
    expect(
      embedOriginOf({ destination: null, asked: null, origins, hostedPage: false }),
    ).toBeNull();
  });
});

describe("the form and the month", () => {
  const settings: ChatSettings = {
    enabled: true,
    greeting: "  Hi!  ",
    color: "#ABCDEF",
    sources: "all",
    sourceIds: [3],
    origins: ["https://shop.example.com"],
    hostedPage: false,
    publicKey: KEY,
    monthlyLimit: 100,
  };

  it("sends trimmed texts, and the chosen files only when it reads the chosen ones", () => {
    expect(bodyOf(settings)).toEqual({
      enabled: true,
      greeting: "Hi!",
      color: "#abcdef",
      sources: "all",
      source_ids: [],
      origins: ["https://shop.example.com"],
      hosted_page: false,
      monthly_limit: 100,
    });
    expect(bodyOf({ ...settings, greeting: "   ", sources: "chosen", color: "x" })).toMatchObject({
      greeting: null,
      source_ids: [3],
      color: null,
    });
  });

  it("measures the month, without a bar when there is no limit", () => {
    const usage = { used: 50, limit: 200, planLimit: null, resetsAt: "2027-01-01T00:00:00Z" };
    expect(usedPercent(usage)).toBe(25);
    expect(usedPercent({ ...usage, used: 500 })).toBe(100);
    expect(usedPercent({ ...usage, limit: null })).toBeNull();
  });

  it("speaks the language of the page, else English", () => {
    expect(visitorLanguageOf("es")).toBe("es");
    expect(visitorLanguageOf("zh-CN")).toBe("zh-CN");
    expect(visitorLanguageOf("fr")).toBe("en");
  });
});
