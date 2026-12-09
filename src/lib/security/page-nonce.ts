/**
 * The nonce of the page, read in the browser.
 *
 * The server writes a new nonce on every response (Content-Security-Policy `style-src` and `script-src`) and puts it on the
 * `<script>` tags of the page. The browser hides the attribute but keeps the value in the `nonce` property of the element.
 * A library that adds a `<style>` while the page runs (the list of a select, the lock that stops the page from scrolling
 * behind a dialog) needs that nonce, or the policy refuses its style. Import this file by its path, not from the barrel
 * of `lib/security`: the barrel brings `node:crypto` along.
 */
export function pageNonce(doc?: Pick<Document, "scripts">): string | undefined {
  // On the server there is no document: the typeof check is what tells
  const page = doc ?? (typeof document === "undefined" ? undefined : document);
  if (page === undefined) return undefined;
  for (const script of Array.from(page.scripts)) {
    if (script.nonce !== "") return script.nonce;
  }
  return undefined;
}
