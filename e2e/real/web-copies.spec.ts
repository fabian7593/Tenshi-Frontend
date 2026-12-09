import { createOwner } from "./accounts";
import { expect, test } from "./fixtures";
import { signIn } from "./ui";
import { parseSessionKeys } from "../../src/lib/config/schema";
import { SESSION_COOKIE } from "../../src/lib/session/cookies";
import { openSession, sealSession } from "../../src/lib/session/payload";

/**
 * Two copies of the web (ports 3102 and 3103) on the same backend, with the same session of a person. Both find the access
 * token expired at the same moment and both ask the backend to renew it with the SAME refresh token. The backend answers
 * both with the same successor inside `JWT.REFRESH_TOKEN.REUSE_GRACE_SECONDS`, so neither copy ends the session: that is why
 * the web needs no Redis. (A single copy never sends the same token twice: it makes one call for all the requests of the
 * session, `createRenewer`, and that part is covered by the unit tests.)
 */
test("two copies of the web renew the same expired session at once and both stay signed in", async ({
  page,
  browser,
  real,
  guard,
}) => {
  const owner = await createOwner(real, "Copies Co");
  await signIn(page, owner.email, owner.password);
  const cookies = await page.context().cookies(real.settings.webOrigin);
  const sealed = cookies.find((cookie) => cookie.name === SESSION_COOKIE)?.value;
  expect(sealed).toBeTruthy();

  // The same session with an access token that is already expired (sealed with the key of the web, like the web does)
  const keys = parseSessionKeys(real.settings.webEnv.TENSHI_FRONTEND_SESSION_KEYS ?? "").keys;
  const opened = openSession(sealed ?? "", keys, Date.now());
  if (!opened.ok) throw new Error(`The session cookie was not opened (${opened.error})`);
  const expired = { ...opened.value.data, atExp: Math.floor(Date.now() / 1000) - 30 };
  const stale = sealSession(expired, keys, Date.now());

  const contexts = await Promise.all(
    [real.settings.webOrigin, real.settings.secondWebOrigin].map(async (origin) => {
      const context = await browser.newContext({ baseURL: origin });
      guard.watch(context);
      await context.addCookies([{ name: SESSION_COOKIE, value: stale, url: origin }]);
      return { context, page: await context.newPage() };
    }),
  );

  // Both copies get the request at the same moment
  const answers = await Promise.all(
    contexts.map(({ page: tab }) => tab.goto("/app", { waitUntil: "domcontentloaded" })),
  );
  for (const [index, answer] of answers.entries()) {
    expect(answer?.status(), `copy ${index + 1} answered`).toBe(200);
    expect(contexts[index]?.page.url(), `copy ${index + 1} kept the session`).not.toMatch(
      /sign-in/,
    );
  }

  // Both copies renewed the session, and both hold the same successor of the refresh token (the grace of the backend)
  const successors: string[] = [];
  for (const { context } of contexts) {
    const value = (await context.cookies()).find((cookie) => cookie.name === SESSION_COOKIE)?.value;
    const renewed = openSession(value ?? "", keys, Date.now());
    if (!renewed.ok) throw new Error(`The renewed cookie was not opened (${renewed.error})`);
    expect(renewed.value.data.atExp).toBeGreaterThan(Date.now() / 1000);
    successors.push(renewed.value.data.rt);
  }
  expect(successors[0]).toBe(successors[1]);
  expect(successors[0]).not.toBe(opened.value.data.rt);

  // Each copy wrote the renewed session: the next page of each one still opens as the same person
  for (const { page: tab } of contexts) {
    await tab.goto("/account/sessions", { waitUntil: "networkidle" });
    expect(tab.url()).not.toMatch(/sign-in/);
    await expect(tab.getByRole("heading", { name: "Your sessions" })).toBeVisible();
  }
  for (const { context } of contexts) await context.close();
});
