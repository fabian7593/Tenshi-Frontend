---
name: tenshi-frontend-ui-check
description: Take screenshots of Tenshi Frontend at the tested widths in both themes and run the accessibility checks. Use after any visual change and before asking the owner to approve it.
---

# UI check

1. Accessibility and widths, both themes, Chromium: `npm run e2e` (the `screens`, `a11y` and `responsive` specs run axe and check there is no horizontal scroll).
2. Every component in every state, light and dark: start the app in development and open `/dev/components`. This route does not exist in production.
3. Screenshots of the templates: `npm run tf -- docs screenshots` (`--check` only verifies they are not older than the templates).
4. Screens to cover when they exist: the sign-up and the first screen after signing in, with the newsletter of the backend on and off; `/account/notifications`, the bell open, the detail and the edit form of `/platform/notification`, and `/dev/components`.
5. **Before asking for approval, also test against a real backend (the demo), not only the fake one.** The fake backend answers what we expect; the real one answers what it does (for example `TINYINT` as 0/1). This slipped through on 3 Dec.
6. Look at the result with your own eyes (browser) at 375, 768 and 1440 px. Report what you saw, not only what passed.
