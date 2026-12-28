import { expect, test, type APIRequestContext } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import {
  LANGUAGES,
  THEMES,
  USERS,
  open,
  overflow,
  resetMock,
  signIn,
  speak,
  useTheme,
} from "./helpers";

/** The lists of options of the platform (module `udc`): whoever runs the SaaS decides what its forms offer. */
interface Kept {
  on: boolean;
  lists: Record<string, string[]>;
}
const listsMock = async (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  (await request.post(`${E2E.mockUrl}/__lists`, { data })).json() as Promise<Kept>;
const petsOf = async (request: APIRequestContext) => (await listsMock(request)).lists.PET_KIND;

test.beforeEach(async ({ request }) => {
  await resetMock(request);
  await listsMock(request, { on: true });
});

test("the lists by name, with how many options each one has and the ones no form uses", async ({
  page,
}) => {
  await signIn(page, USERS.superAdmin);
  await open(page, "/platform/lists");
  await expect(page.getByRole("heading", { level: 1, name: "Lists of options" })).toBeVisible();
  const lists = page.getByTestId("platform-lists");
  await expect(lists.getByRole("link", { name: /Kinds of pet/ })).toContainText("3 options");
  await expect(lists.getByRole("link", { name: /Colors/ })).toContainText("No options yet");
  await expect(lists.getByRole("link", { name: /Reasons/ })).toContainText("No form uses it");
  // Nobody reads a code
  await expect(page.getByText(/PET_KIND|OLD_REASON/)).toHaveCount(0);
  await expectNoViolations(page, "the lists");
});

test("add, edit, move and remove an option", async ({ page, request }) => {
  await signIn(page, USERS.superAdmin);
  await open(page, "/platform/lists");
  await page.getByRole("link", { name: /Kinds of pet/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Kinds of pet" })).toBeVisible();

  // Only a name is asked. One that is already there is refused before it is sent
  await page.getByTestId("option-add").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill("cat");
  await dialog.getByTestId("option-save").click();
  await expect(dialog.getByText("This list already has an option with that name.")).toBeVisible();
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill("Rabbit");
  await dialog.getByTestId("option-save").click();
  await expect(dialog).toBeHidden();
  const rows = page.getByTestId("option-list").getByRole("listitem");
  await expect(rows).toHaveCount(4);
  await expect(rows.last()).toContainText("Rabbit");
  await expectNoViolations(page, "the options of a list");

  // With the keyboard: the focus goes with the option
  await page.getByRole("button", { name: "Move Rabbit up" }).focus();
  await page.keyboard.press("Enter");
  await expect(rows.nth(2)).toContainText("Rabbit");
  await expect(page.getByRole("button", { name: "Move Rabbit up" })).toBeFocused();
  await expect.poll(() => petsOf(request)).toEqual(["Dog", "Cat", "Rabbit", "Bird"]);

  await page.getByRole("button", { name: "Edit Bird" }).click();
  await page.getByRole("dialog").getByRole("textbox", { name: "Name", exact: true }).fill("Parrot");
  await page.getByTestId("option-save").click();
  await expect(rows.last()).toContainText("Parrot");

  await page.getByRole("button", { name: "Remove Cat" }).click();
  const asking = page.getByRole("dialog", { name: "Remove Cat?" });
  await expect(asking).toContainText("still shows its name");
  await expectNoViolations(page, "removing an option", true);
  await asking.getByRole("button", { name: "Remove" }).click();
  await expect(rows).toHaveCount(3);
  expect(await petsOf(request)).toEqual(["Dog", "Rabbit", "Parrot"]);
});

test("a list with nothing in it, and one that does not exist", async ({ page }) => {
  await signIn(page, USERS.superAdmin);
  await open(page, "/platform/lists/PET_COLOR");
  await expect(page.getByText("This list has no options yet")).toBeVisible();
  await page.goto("/platform/lists/NOT_A_LIST");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByTestId("option-add")).toHaveCount(0);
});

test("only who may edit the lists opens them", async ({ page }) => {
  await signIn(page, USERS.owner);
  await page.goto("/platform/lists");
  await expect(page.getByTestId("platform-lists")).toHaveCount(0);
});

for (const theme of THEMES)
  test(`whole on a phone, in every language (${theme})`, async ({ page }) => {
    test.slow();
    await useTheme(page, theme);
    await signIn(page, USERS.superAdmin);
    await page.setViewportSize({ width: 375, height: 812 });
    for (const language of LANGUAGES) {
      await open(page, "/platform/lists/PET_KIND");
      await speak(page, language);
      await expect(page.getByTestId("option-list")).toBeVisible();
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      await page.getByTestId("option-add").click();
      // Away from the window: an (i) that lands under the mouse opens its note while the colors are being judged
      await page.mouse.move(0, 0);
      await expectNoViolations(page, `a new option, ${language}, ${theme}`, true);
      await page.keyboard.press("Escape");
    }
  });
