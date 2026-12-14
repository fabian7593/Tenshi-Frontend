/* eslint-disable @typescript-eslint/no-unnecessary-condition, @typescript-eslint/unbound-method */
import { afterEach } from "vitest";

// Component tests (jsdom) get the Testing Library matchers and a clean DOM after each test.
const isDom = typeof document !== "undefined";
if (isDom) {
  await import("@testing-library/jest-dom/vitest");
  const { cleanup } = await import("@testing-library/react");
  afterEach(() => {
    cleanup();
  });

  // jsdom has no layout engine: the parts of the browser that Radix UI and cmdk ask for are stubbed
  class ResizeObserverStub {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  globalThis.ResizeObserver ??= ResizeObserverStub;
  Element.prototype.scrollIntoView ??= () => undefined;
  // jsdom only says "not implemented": the chat follows the end of the page with it
  window.scrollTo = () => undefined;
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.setPointerCapture ??= () => undefined;
  Element.prototype.releasePointerCapture ??= () => undefined;
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
    onchange: null,
  })) as typeof window.matchMedia;
}
