import type { Change } from "./change";
import { CHANGED, DRAWN_FOR_HEADER, DRAWN_FOR_PATH, PAYS_HEADER, SIGNED_OUT } from "./mark";

/**
 * The browser side of `mark.ts`. It runs before any other code of the page (`instrumentation-client.ts`) and does two
 * things:
 *
 * 1. It writes the mark of the page in EVERY request to this web: actions, page changes, uploads. Next.js has no option
 *    to add a header to its own requests, and it calls `window.fetch` at the moment of each one, so this is the one place
 *    where no screen has to remember anything. The server closes the door when the header is missing, so a mistake here
 *    stops the app instead of touching the wrong company.
 * 2. It notices that another tab changed who is signed in: at once, when a page of somebody else is opened in this
 *    browser, and when the person comes back to this tab. `OtherTabDialog` shows it.
 */

export interface TabState {
  change: Change | null;
  /** The server refused something this page asked for: part of the page is waiting for an answer that will not come. */
  refused: boolean;
}

const CALM: TabState = { change: null, refused: false };
let state = CALM;
let channel: BroadcastChannel | null = null;
let asking: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: TabState): void {
  state = next;
  for (const listener of listeners) listener();
}

/** For `useSyncExternalStore`. */
export const tabState = (): TabState => state;
export const calmTab = (): TabState => CALM;
export function subscribeTab(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whom this page was drawn for, as the server wrote it in `<html>`. */
const pageMark = (): string => document.documentElement.dataset.drawnFor ?? "";

const toThisWeb = (address: string | URL): boolean =>
  new URL(address, window.location.href).origin === window.location.origin;

/** Asks the server who is signed in now and keeps what changed. One question at a time. */
function ask(): Promise<void> {
  asking ??= readChange().finally(() => {
    asking = null;
  });
  return asking;
}

async function readChange(): Promise<void> {
  let change: Change | null = null;
  try {
    const answer = await fetch(DRAWN_FOR_PATH, { cache: "no-store" });
    if (answer.status === 204) {
      // The same holder again. What was refused in between is lost, so the page is drawn again
      if (state.refused) window.location.reload();
      else set(CALM);
      return;
    }
    if (answer.ok) change = (await answer.json()) as Change;
  } catch {
    // No connection: nothing is known
  }
  // Without an answer the page stays as it is, unless the server already refused something
  set({ ...state, change: change ?? (state.refused ? { kind: "unknown" } : state.change) });
}

/**
 * Who wants the body of a request the server refused at the door (`409`, `CHANGED`): that request reached nothing, so
 * what it was about (a payment and its `Idempotency-Key`) is over. The checkout uses it to forget its attempt.
 */
const refusedBodies = new Set<(body: string) => void>();
export function onRefusedRequest(listener: (body: string) => void): () => void {
  refusedBodies.add(listener);
  return () => {
    refusedBodies.delete(listener);
  };
}

/** The server refused a request of this page: it is of another company or account. */
function refused(): void {
  // A page without the window (the welcome page, a public one) is drawn again: it has nothing of a company to lose
  if (listeners.size === 0) {
    window.location.reload();
    return;
  }
  set({ ...state, refused: true });
  void ask();
}

/** Puts the session back where this page was, and tells the other tabs. `false`: it could not. */
export async function goBack(): Promise<boolean> {
  try {
    if (!(await fetch(DRAWN_FOR_PATH, { method: "POST" })).ok) return false;
  } catch {
    return false;
  }
  channel?.postMessage(pageMark());
  await ask();
  return true;
}

function markFetch(): void {
  const send = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    if (!toThisWeb(input instanceof Request ? input.url : input)) return send(input, init);
    const headers = new Headers(
      init?.headers ?? (input instanceof Request ? input.headers : undefined),
    );
    headers.set(DRAWN_FOR_HEADER, pageMark());
    if (document.documentElement.dataset.pays !== undefined) headers.set(PAYS_HEADER, "1");
    const answer = await send(input, { ...init, headers });
    // A redirect means that this very request changed the company on its way: Next.js loads the new address by itself
    if (answer.headers.get(DRAWN_FOR_HEADER) !== CHANGED || answer.redirected) return answer;
    const body = init?.body;
    if (typeof body === "string") for (const listener of refusedBodies) listener(body);
    refused();
    // Nobody can use the answer: the page stays still under the window until the person chooses
    return new Promise<Response>(() => undefined);
  };
}

/** The uploads that show their progress use `XMLHttpRequest`. */
function markUploads(): void {
  const { prototype } = XMLHttpRequest;
  const open = Reflect.get(prototype, "open") as (...args: unknown[]) => void;
  prototype.open = function (this: XMLHttpRequest, ...args: unknown[]) {
    open.apply(this, args);
    if (!toThisWeb(args[1] as string | URL)) return;
    this.setRequestHeader(DRAWN_FOR_HEADER, pageMark());
    this.addEventListener("load", () => {
      if (this.getResponseHeader(DRAWN_FOR_HEADER) === CHANGED) refused();
    });
  };
}

export function watchTab(): void {
  markFetch();
  markUploads();
  channel = new BroadcastChannel("tenshi-drawn-for");
  // A page that shows nothing of anybody has nothing to be told
  const look = () => {
    if (pageMark() !== SIGNED_OUT) void ask();
  };
  channel.onmessage = (event: MessageEvent<unknown>) => {
    if (event.data !== pageMark()) look();
  };
  channel.postMessage(pageMark());
  window.addEventListener("focus", look);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") look();
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) look();
  });
}
