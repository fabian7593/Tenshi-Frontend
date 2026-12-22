// @vitest-environment jsdom
import { NextIntlClientProvider } from "next-intl";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { messagesOf } from "../../../../test/render";

/**
 * The box of the question is drawn by the server and wakes up a moment later in the browser. On a slow phone the person
 * may write in it before that: the words are in the box, and Send has to take them.
 */

vi.mock("next/navigation", () => ({ usePathname: () => "/ai/chat/conv-1" }));

import { Composer } from "./composer";

const messages = messagesOf("en");

let container: HTMLElement | null = null;
afterEach(() => {
  container?.remove();
  container = null;
});

async function wakeWith(written: string, onSend: (message: string) => void) {
  const ui = (
    <NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <Composer busy={false} disabled={false} draft={null} onSend={onSend} />
    </NextIntlClientProvider>
  );
  const root = document.createElement("div");
  container = root;
  root.innerHTML = renderToString(ui);
  document.body.append(root);
  // Written before the page woke up
  const box = root.querySelector("textarea") as HTMLTextAreaElement;
  box.value = written;
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  act(() => {
    hydrateRoot(root, ui);
  });
  await act(async () => Promise.resolve());
  return { box, send: root.querySelector("button[type=submit]") as HTMLButtonElement };
}

describe("the box of the question wakes up in the browser", () => {
  it("keeps what was written before, and Send sends it", async () => {
    const onSend = vi.fn();
    const { box, send } = await wakeWith("Prices of December", onSend);
    expect(box.value).toBe("Prices of December");
    expect(send.disabled).toBe(false);
    act(() => {
      send.click();
    });
    expect(onSend).toHaveBeenCalledWith("Prices of December");
    expect(box.value).toBe("");
  });

  it("with nothing written Send stays off", async () => {
    const { send } = await wakeWith("", vi.fn());
    expect(send.disabled).toBe(true);
  });
});
