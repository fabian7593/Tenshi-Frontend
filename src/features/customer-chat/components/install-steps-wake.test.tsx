// @vitest-environment jsdom
import { NextIntlClientProvider } from "next-intl";
import { act, type ReactElement } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messagesOf } from "../../../../test/render";
import type { ChatView } from "../rules";

/**
 * The server draws the card a moment before the browser wakes it up: "5 seconds ago" there is "35 seconds ago" here.
 * That difference is expected and must not break the page (React error 418 in production).
 */

vi.mock("../actions/company", () => ({ chatAction: vi.fn(), saveChatAction: vi.fn() }));

import { InstallSteps } from "./install-steps";

const SERVER = new Date("2026-12-21T15:00:00.000Z");
const BROWSER = new Date(SERVER.getTime() + 30_000);
const messages = messagesOf("en");

const view = (allowed: boolean): ChatView => ({
  state: "on",
  settings: {
    enabled: true,
    greeting: null,
    color: null,
    sources: "all",
    sourceIds: [],
    origins: ["https://www.example.com"],
    hostedPage: true,
    publicKey: "cc_Q2hhdEZvckN1c3RvbWVyc0V4YW1wbGUx",
    monthlyLimit: null,
  },
  usage: { used: 0, limit: 500, planLimit: 500, resetsAt: "2027-01-01T00:00:00.000Z" },
  files: [],
  seen: [
    {
      website: allowed ? "https://www.example.com" : "https://shop.example.com",
      allowed,
      lastAt: new Date(SERVER.getTime() - 5_000).toISOString(),
    },
  ],
  limits: { maxMessageChars: 500, maxOrigins: 10, keepDays: 90 },
});

const at = (now: Date, ui: ReactElement) => (
  <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC" now={now}>
    {ui}
  </NextIntlClientProvider>
);

let container: HTMLElement | null = null;
afterEach(() => {
  container?.remove();
  container = null;
});

async function wake(allowed: boolean) {
  const ui = (
    <InstallSteps
      view={view(allowed)}
      webOrigin="https://app.example.com"
      onSeen={vi.fn()}
      onWebsiteAdded={vi.fn()}
    />
  );
  const root = document.createElement("div");
  container = root;
  root.innerHTML = renderToString(at(SERVER, ui));
  document.body.append(root);
  const broken = vi.fn();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  act(() => {
    hydrateRoot(root, at(BROWSER, ui), { onRecoverableError: broken });
  });
  // The hydration finishes in the next turns
  await act(async () => Promise.resolve());
  return { broken, text: root.textContent };
}

describe("the card of the chat wakes up in the browser", () => {
  it("“It works on …, … ago” does not break when the browser's clock is ahead", async () => {
    const { broken, text } = await wake(true);
    expect(text).toContain("www.example.com");
    expect(broken).not.toHaveBeenCalled();
  });

  it("“The line was seen on …” does not break either", async () => {
    const { broken, text } = await wake(false);
    expect(text).toContain("shop.example.com");
    expect(broken).not.toHaveBeenCalled();
  });
});
