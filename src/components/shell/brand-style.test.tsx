// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const page = vi.hoisted(() => ({ nonce: undefined as string | undefined }));
vi.mock("@/lib/security/page-nonce", () => ({ pageNonce: () => page.nonce }));

import { BrandStyle } from "./brand-style";

const TEAL = ":root{--accent:#0f766e}";
const styleOf = (root: ParentNode) => root.querySelector("style");

afterEach(() => {
  page.nonce = undefined;
});

describe("BrandStyle", () => {
  it("takes the nonce of the request on the server, and writes the color as it is", () => {
    const css = ':root[data-theme="light"]{--accent:#0f766e}';
    expect(renderToString(<BrandStyle css={css} nonce="first" />)).toBe(
      `<style nonce="first">${css}</style>`,
    );
  });

  it("keeps the nonce of the document in the browser, whatever the next answers of the server bring", () => {
    page.nonce = "document";
    const { container, rerender } = render(<BrandStyle css={TEAL} nonce="second" />);
    expect(styleOf(container)?.nonce).toBe("document");
    rerender(<BrandStyle css=":root{--accent:#9333ea}" nonce="third" />);
    expect(styleOf(container)?.nonce).toBe("document");
    expect(styleOf(container)?.textContent).toBe(":root{--accent:#9333ea}");
  });

  it("is nothing without a color", () => {
    const { container } = render(<BrandStyle css="" nonce="first" />);
    expect(styleOf(container)).toBeNull();
  });
});
