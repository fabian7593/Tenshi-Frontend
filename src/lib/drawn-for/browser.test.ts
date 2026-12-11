// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type * as Browser from "./browser";
import { CHANGED, DRAWN_FOR_HEADER, DRAWN_FOR_PATH, SIGNED_OUT } from "./mark";

const ACME = "7/acme";
const change = { kind: "company", company: "Globex", canGoBack: true };

interface Sent {
  url: string;
  method: string;
  mark: string | null;
}
let sent: Sent[] = [];
/** What the server answers to everything but the question of who is signed in. */
let answer: () => Response;
/** Who is signed in now, as the server tells it. */
let now: () => Response;
const reload = vi.fn();
let tab: typeof Browser;

const refusal = () => new Response(null, { status: 409, headers: { [DRAWN_FOR_HEADER]: CHANGED } });
const settle = () => vi.waitFor(() => expect(tab.tabState().change).not.toBeNull());

/** Another tab of the same browser that draws a page. */
const anotherTab = (mark: string) => {
  new BroadcastChannel("tenshi-drawn-for").postMessage(mark);
};

/** Each test is a new page: what the page before was listening to goes away with it. */
const leave: (() => void)[] = [];
class PageChannel extends BroadcastChannel {
  constructor(name: string) {
    super(name);
    leave.push(() => {
      this.close();
    });
  }
}

beforeEach(async () => {
  vi.stubGlobal("BroadcastChannel", PageChannel);
  const listen = window.addEventListener.bind(window);
  vi.spyOn(window, "addEventListener").mockImplementation((type: string, listener: unknown) => {
    const added = listener as EventListener;
    listen(type, added);
    leave.push(() => {
      window.removeEventListener(type, added);
    });
  });
  sent = [];
  answer = () => new Response("ok");
  now = () => Response.json(change);
  document.documentElement.dataset.drawnFor = ACME;
  vi.stubGlobal("location", {
    href: "http://localhost:3000/org/members",
    origin: "http://localhost:3000",
    reload,
  });
  window.fetch = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : input.toString();
    sent.push({
      url,
      method: init?.method ?? "GET",
      mark: new Headers(init?.headers).get(DRAWN_FOR_HEADER),
    });
    return Promise.resolve(url === DRAWN_FOR_PATH ? now() : answer());
  });
  vi.resetModules();
  tab = await import("./browser");
  tab.watchTab();
});
afterEach(() => {
  for (const stop of leave.splice(0)) stop();
  vi.unstubAllGlobals();
  reload.mockReset();
});

describe("every request of the page", () => {
  it("says whom the page was drawn for, keeping what it already says", async () => {
    await fetch("/org/members", { method: "POST", headers: { "next-action": "a" } });
    await fetch(new URL("http://localhost:3000/billing"));
    expect(sent).toEqual([
      { url: "/org/members", method: "POST", mark: ACME },
      { url: "http://localhost:3000/billing", method: "GET", mark: ACME },
    ]);
  });

  it("says it to this web only, never to a provider of payments", async () => {
    await fetch("https://api.stripe.com/v1/tokens", { method: "POST" });
    expect(sent[0]?.mark).toBeNull();
  });

  it("says it in the uploads too", () => {
    const set = vi.spyOn(XMLHttpRequest.prototype, "setRequestHeader");
    new XMLHttpRequest().open("POST", "/org/brand/logo");
    expect(set).toHaveBeenCalledWith(DRAWN_FOR_HEADER, ACME);
    set.mockClear();
    new XMLHttpRequest().open("POST", "https://files.example.com/");
    expect(set).not.toHaveBeenCalled();
  });
});

describe("a refused request", () => {
  it("leaves the page still and says what changed", async () => {
    const heard = vi.fn();
    tab.subscribeTab(heard);
    answer = refusal;
    const asked = vi.fn();
    void fetch("/billing/checkout", { method: "POST" }).then(asked);
    await settle();
    expect(tab.tabState()).toEqual({ change, refused: true });
    expect(heard).toHaveBeenCalled();
    expect(asked).not.toHaveBeenCalled();
  });

  it("hands its body to who listens: that request reached nothing", async () => {
    tab.subscribeTab(vi.fn());
    const bodies = vi.fn();
    const stop = tab.onRefusedRequest(bodies);
    await fetch("/billing/checkout", { method: "POST", body: '[{"key":"k-1"}]' });
    expect(bodies).not.toHaveBeenCalled();
    answer = refusal;
    void fetch("/billing/checkout", { method: "POST", body: '[{"key":"k-2"}]' });
    await settle();
    expect(bodies).toHaveBeenCalledExactlyOnceWith('[{"key":"k-2"}]');
    stop();
    void fetch("/org", { method: "POST", body: "[]" });
    await vi.waitFor(() => expect(sent).toHaveLength(4));
    expect(bodies).toHaveBeenCalledTimes(1);
  });

  it("says that the page is out of date when nobody can say what changed", async () => {
    tab.subscribeTab(vi.fn());
    answer = refusal;
    now = () => new Response(null, { status: 503 });
    void fetch("/org", { method: "POST" });
    await settle();
    expect(tab.tabState().change).toEqual({ kind: "unknown" });
  });

  it("draws the page again where there is no window to say it (a public page)", async () => {
    answer = refusal;
    void fetch("/welcome", { method: "POST" });
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  });

  it("is handed to Next.js when the request itself changed the company on its way", async () => {
    answer = () => Object.defineProperty(refusal(), "redirected", { value: true });
    expect((await fetch("/org")).status).toBe(409);
    expect(tab.tabState().change).toBeNull();
  });
});

describe("a change in another tab", () => {
  it("is noticed at once, before the person touches anything", async () => {
    anotherTab("7/globex");
    await settle();
    expect(tab.tabState()).toEqual({ change, refused: false });
  });

  it("is noticed when the person comes back to the tab", async () => {
    window.dispatchEvent(new Event("focus"));
    await settle();
    expect(sent).toEqual([{ url: DRAWN_FOR_PATH, method: "GET", mark: ACME }]);
  });

  it("is not asked about when another tab shows the same company, nor by a page with nobody signed in", async () => {
    anotherTab(ACME);
    document.documentElement.dataset.drawnFor = SIGNED_OUT;
    window.dispatchEvent(new Event("focus"));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(sent).toEqual([]);
  });

  it("goes away when the company comes back, and the page stays as it was", async () => {
    window.dispatchEvent(new Event("focus"));
    await settle();
    now = () => new Response(null, { status: 204 });
    window.dispatchEvent(new Event("focus"));
    await vi.waitFor(() => expect(tab.tabState().change).toBeNull());
    expect(reload).not.toHaveBeenCalled();
  });

  it("stays quiet without a connection", async () => {
    now = () => {
      throw new TypeError("offline");
    };
    window.dispatchEvent(new Event("focus"));
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(tab.tabState().change).toBeNull();
  });
});

describe("the way back", () => {
  it("asks the server, tells the other tabs and closes the window with the page as it was", async () => {
    window.dispatchEvent(new Event("focus"));
    await settle();
    const other = new BroadcastChannel("tenshi-drawn-for");
    const heard = vi.fn();
    other.onmessage = (event: MessageEvent<unknown>) => {
      heard(event.data);
    };
    now = () => new Response(null, { status: 204 });
    expect(await tab.goBack()).toBe(true);
    expect(sent.slice(-2).map((item) => item.method)).toEqual(["POST", "GET"]);
    expect(tab.tabState().change).toBeNull();
    expect(reload).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(heard).toHaveBeenCalledWith(ACME));
  });

  it("draws the page again when the server had refused something in between", async () => {
    tab.subscribeTab(vi.fn());
    answer = refusal;
    void fetch("/billing/checkout", { method: "POST" });
    await settle();
    now = () => new Response(null, { status: 204 });
    expect(await tab.goBack()).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("says when it could not", async () => {
    now = () => new Response(null, { status: 409 });
    expect(await tab.goBack()).toBe(false);
    now = () => {
      throw new TypeError("offline");
    };
    expect(await tab.goBack()).toBe(false);
  });
});
