import { describe, expect, it } from "vitest";
import { legalLinks } from "./links";
import { isSafeHref, parseMarkdown } from "./markdown";

describe("the markdown of a legal text", () => {
  it("reads headings, paragraphs and lists, and never produces HTML", () => {
    const blocks = parseMarkdown(
      "# Terms\n\nHello <script>alert(1)</script> **you**.\n\n- one\n- two",
    );
    expect(blocks[0]).toMatchObject({ kind: "heading", level: 1 });
    const paragraph = blocks[1];
    expect(paragraph?.kind).toBe("paragraph");
    expect(JSON.stringify(paragraph)).toContain("<script>");
    expect(blocks[2]).toMatchObject({ kind: "list", ordered: false });
  });

  it("keeps only safe addresses as links", () => {
    expect(isSafeHref("https://example.com/a")).toBe(true);
    expect(isSafeHref("/privacy")).toBe(true);
    expect(isSafeHref("mailto:legal@example.com")).toBe(true);
    expect(isSafeHref("javascript:alert(1)")).toBe(false);
    expect(isSafeHref("//evil.example")).toBe(false);
    expect(isSafeHref("data:text/html,x")).toBe(false);
  });
});

describe("the links to the legal pages", () => {
  it("points to the page of the site, or to the address the project gave", () => {
    const links = legalLinks({
      TERMS: { SOURCE: "file" },
      PRIVACY: { SOURCE: "link", URL: "https://example.com/privacy" },
    } as never);
    expect(links.terms).toEqual({ href: "/terms", external: false });
    expect(links.privacy).toEqual({ href: "https://example.com/privacy", external: true });
  });

  it("goes to the main address from the own domain of a company", () => {
    const links = legalLinks(
      {
        TERMS: { SOURCE: "file" },
        PRIVACY: { SOURCE: "link", URL: "https://example.com/privacy" },
      } as never,
      "https://app.example.com",
    );
    expect(links.terms).toEqual({ href: "https://app.example.com/terms", external: true });
    expect(links.privacy).toEqual({ href: "https://example.com/privacy", external: true });
  });
});
