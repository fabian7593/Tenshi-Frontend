import { HOSTED_PREFIX, WIDGET_MESSAGE } from "./rules";

/**
 * The script a company pastes in its website (`/c/widget.js`). It only adds a frame with the page of the chat
 * (`/c/<key>?origin=<the website>`), small with its button, bigger when the visitor opens it; the page of the chat says
 * so with a message the script accepts only from that frame and from the web. The frame does not show until then: a
 * website that is not in the list of the company, or a chat that is off, never shows a broken square to a visitor. A
 * frame that never says it is there is taken away, and the console says what to do. No
 * cookies, nothing of the website is read but its address. Plain ES5 so that any website runs it.
 */

/** How long the page of the chat has to say it is there, once its frame loaded. */
export const READY_MS = 8000;

export function widgetScript(): string {
  return `(function () {
  "use strict";
  var script = document.currentScript;
  if (!script || window.__tenshiCustomerChat) return;
  var key = script.getAttribute("data-key") || "";
  if (!/^cc_[A-Za-z0-9_-]{20,40}$/.test(key)) return;
  window.__tenshiCustomerChat = true;
  var base = new URL(script.src).origin;
  var frame = document.createElement("iframe");
  frame.src = base + "${HOSTED_PREFIX}" + key + "?origin=" + encodeURIComponent(window.location.origin);
  frame.title = script.getAttribute("data-title") || "Chat";
  frame.setAttribute("allow", "clipboard-write");
  var style = frame.style;
  style.position = "fixed";
  style.border = "0";
  style.background = "transparent";
  style.colorScheme = "normal";
  style.zIndex = "2147483000";
  style.maxWidth = "100vw";
  style.maxHeight = "100vh";
  style.visibility = "hidden";
  var open = false;
  var ready = false;
  function size() {
    var phone = window.innerWidth < 480;
    if (open && phone) {
      style.right = "0"; style.bottom = "0"; style.width = "100vw"; style.height = "100%";
    } else if (open) {
      style.right = "16px"; style.bottom = "16px"; style.width = "400px"; style.height = "min(640px, calc(100vh - 32px))";
    } else {
      style.right = "12px"; style.bottom = "12px"; style.width = "80px"; style.height = "80px";
    }
  }
  window.addEventListener("message", function (event) {
    if (event.origin !== base || event.source !== frame.contentWindow) return;
    var data = event.data;
    if (!data || data.type !== "${WIDGET_MESSAGE}") return;
    ready = true;
    style.visibility = "visible";
    open = data.open === true;
    size();
  });
  frame.addEventListener("load", function () {
    setTimeout(function () {
      if (ready || !frame.parentNode) return;
      frame.parentNode.removeChild(frame);
      console.warn("[chat] The chat is off, or it is not allowed on " + window.location.origin +
        ". Add this address in the settings of the chat (Your websites), save, and load the page again.");
    }, ${String(READY_MS)});
  });
  window.addEventListener("resize", size);
  size();
  function place() { (document.body || document.documentElement).appendChild(frame); }
  // Pasted in the <head>: the page has no body yet
  if (document.body || document.readyState !== "loading") place();
  else document.addEventListener("DOMContentLoaded", place);
})();
`;
}

/** The answer of `/c/widget.js`: the script, kept five minutes by browsers and caches. */
export function widgetResponse(): Response {
  return new Response(widgetScript(), {
    status: 200,
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
}
