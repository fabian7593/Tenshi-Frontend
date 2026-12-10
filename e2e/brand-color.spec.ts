import { expect, test, type Page } from "@playwright/test";
import {
  accentOf,
  expectAccent,
  expectSameDocument,
  markDocument,
  refusals,
  rgb,
} from "./brand-color";
import { ACME, brandCompany, tenancy } from "./domains";
import { USERS, open, resetMock, submitSignIn, visible } from "./helpers";

/**
 * The color of a company at the main address, while the person goes on without loading the document again: from the sign-in
 * page of the company to the app and back, and from one company to another. The same at an own domain is in
 * `custom-domain.spec.ts`.
 */

const GLOBEX = "org-2";
const TEAL = "#0f766e";
const PURPLE = "#9333ea";

const switcher = (page: Page, company: string) => visible(page, "button", `Company: ${company}`);

test.beforeEach(async ({ page, request }) => {
  await resetMock(request);
  await tenancy(request, { branding: "white_label" });
  // On the light theme both colors are worn as they are
  await page.emulateMedia({ colorScheme: "light" });
});

test("from the sign-in page of a company to the app, and out, its color is right at once", async ({
  page,
  request,
}) => {
  await page.goto("/sign-in");
  const ofTheApp = await accentOf(page);
  await brandCompany(request, ACME.id, { name: "Studio Norte", accent: TEAL });
  const refused = refusals(page);

  await page.goto("/o/acme-inc/sign-in");
  await expectAccent(page, rgb(TEAL));
  await markDocument(page);
  await submitSignIn(page, USERS.owner);
  await expect(switcher(page, "Acme Inc.")).toBeVisible();
  await expectAccent(page, rgb(TEAL));
  await expectSameDocument(page);

  // Signed out at the main address nobody's color stays
  await visible(page, "button", "Menu of Olga Owner").click();
  await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expectAccent(page, ofTheApp);
  expect(refused).toEqual([]);
});

test("each company has its own color right after switching to it", async ({ page, request }) => {
  await brandCompany(request, GLOBEX, { name: "Globex Lab", accent: PURPLE });
  await brandCompany(request, ACME.id, { name: "Studio Norte", accent: TEAL });
  const refused = refusals(page);
  // The normal sign-in page has no color of a company: the first one arrives with the app
  await page.goto("/sign-in");
  await markDocument(page);
  await submitSignIn(page, USERS.owner);
  await expect(switcher(page, "Acme Inc.")).toBeVisible();
  await expectAccent(page, rgb(TEAL));

  for (const [from, to, color] of [
    ["Acme Inc.", "Globex", PURPLE],
    ["Globex", "Acme Inc.", TEAL],
  ] as const) {
    await switcher(page, from).click();
    await page.getByRole("menuitemradio", { name: to }).click();
    await expect(switcher(page, to)).toBeVisible();
    await expectAccent(page, rgb(color));
  }
  await expectSameDocument(page);
  // And it stays when the document is loaded again
  await open(page, "/app");
  await expectAccent(page, rgb(TEAL));
  expect(refused).toEqual([]);
});
