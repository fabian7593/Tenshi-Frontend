import { z } from "zod";
import { watchTab } from "@/lib/drawn-for/browser";
import { pageNonce } from "@/lib/security/page-nonce";

/**
 * Runs in the browser before any other code of the app (Next.js `instrumentation-client`).
 *
 * 1. Zod builds a faster parser with `new Function` when the page allows it, and finds out by trying. The page does not
 *    allow it (the Content-Security-Policy has no `'unsafe-eval'`): the try is caught, but the browser still reports it as
 *    a policy violation in the console. `jitless` makes Zod skip the try and use its normal parser, which is the one that
 *    runs anyway. The server is not affected: it keeps the fast parser.
 * 2. The lock that stops the page from scrolling behind a dialog (`react-remove-scroll`, used by the Radix dialogs and
 *    selects) adds a `<style>` while the page runs. It reads the nonce from `__webpack_nonce__`, which Turbopack does not
 *    fill: it is set here, with the nonce of the page, so the policy accepts that style.
 * 3. Every request of the page says whom the page was drawn for, and the tab notices when another tab changes it
 *    (`lib/drawn-for/browser.ts`). Here, because it has to be in place before the first request.
 */
z.config({ jitless: true });
Object.assign(globalThis, { __webpack_nonce__: pageNonce() });
watchTab();
