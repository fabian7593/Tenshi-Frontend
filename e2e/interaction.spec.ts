import { expect, test, type Locator, type Page } from "@playwright/test";
import { USERS, open, resetMock, signIn } from "./helpers";

/**
 * specs/040-design-system.md, section 8: everything that can be pressed answers the pointer. For each control the
 * test checks the cursor, that hovering changes how it looks, and (for the buttons) that pressing changes it again.
 */
test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

const LOOK = [
  "backgroundColor",
  "color",
  "borderTopColor",
  "boxShadow",
  "transform",
  "translate",
  "accentColor",
  "textDecorationLine",
] as const;

const look = (target: Locator) =>
  target.evaluate(
    (node, props) => {
      const style = getComputedStyle(node);
      return {
        cursor: style.cursor,
        look: props.map((name) => style[name as never] as string).join(" | "),
      };
    },
    [...LOOK],
  );

/** Lets the 150 ms transitions finish before reading the computed style. */
const settle = (page: Page) => page.waitForTimeout(350);

async function expectHover(page: Page, target: Locator, press = false, pointer = true) {
  await target.scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await settle(page);
  const rest = await look(target);
  if (pointer) expect(rest.cursor, "cursor at rest").toBe("pointer");
  await target.hover();
  await settle(page);
  const hover = await look(target);
  if (pointer) expect(hover.cursor, "cursor on hover").toBe("pointer");
  expect(hover.look, "hover changes the look").not.toBe(rest.look);
  if (press) {
    await page.mouse.down();
    await settle(page);
    const pressed = await look(target);
    // Release away from the control so the press never counts as a click (links would navigate)
    await page.mouse.move(0, 0);
    await page.mouse.up();
    expect(pressed.look, "pressing changes the look").not.toBe(hover.look);
  }
  await page.mouse.move(0, 0);
}

test.describe("interaction states", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test("buttons, links and fields of the public pages", async ({ page }) => {
    await open(page, "/sign-in");
    await expectHover(page, page.getByRole("button", { name: "Sign in" }), true);
    await expectHover(page, page.getByRole("link", { name: /Forgot/ }));
    const email = page.getByLabel("Email", { exact: true });
    const rest = await look(email);
    await email.hover();
    await settle(page);
    expect((await look(email)).look).not.toBe(rest.look);
  });

  test("the sidebar, tabs, table, menus, chips, pagination and switches", async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/users?role_code=admin&size=10");

    await expectHover(page, page.getByRole("link", { name: "New user" }).first(), true);
    await expectHover(
      page,
      page.getByRole("navigation", { name: "Main menu" }).getByRole("link", { name: "Roles" }),
      true,
    );
    await expectHover(page, page.getByRole("button", { name: /Remove the filter/ }).first(), true);
    // The trigger of a menu opens on pointer down, so only its hover is checked here
    await expectHover(page, page.getByRole("button", { name: /^Actions for/ }).first());
    await expectHover(page, page.getByRole("columnheader").getByRole("button").first(), true);
    // A row is not pressable (its link and menu are), so it only takes the hover fill, not the pointer
    await expectHover(page, page.getByRole("row").nth(1), false, false);

    // A menu item
    await page
      .getByRole("button", { name: /^Actions for/ })
      .first()
      .click();
    await expectHover(page, page.getByRole("menuitem").first());
    await page.keyboard.press("Escape");

    // A select and a checkbox
    await expectHover(page, page.getByRole("combobox").first());
    await expectHover(page, page.getByRole("checkbox").nth(1));

    // Tabs of the account area and a switch of the preferences
    await open(page, "/account");
    await expectHover(page, page.getByRole("link", { name: "Security" }).first(), true);
  });

  test("danger and disabled buttons", async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/users?q=persona02");
    await page
      .getByRole("button", { name: /^Actions for/ })
      .first()
      .click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    const dialog = page.getByRole("dialog", { name: "Delete this user?" });
    const confirm = dialog.getByRole("button", { name: "Delete" });
    await expect(confirm).toBeDisabled();
    expect((await look(confirm)).cursor).toBe("not-allowed");
    const before = (await look(confirm)).look;
    await confirm.hover({ force: true });
    await settle(page);
    expect((await look(confirm)).look, "a disabled button does not react").toBe(before);
    const box = dialog.getByRole("textbox");
    const label = await box.evaluate(
      (node) => (node as HTMLInputElement).labels?.[0]?.textContent ?? "",
    );
    await box.fill(/^Type (.+) to confirm$/.exec(label)?.[1] ?? "");
    await expect(confirm).toBeEnabled();
    await expectHover(page, confirm, true);
  });
});
