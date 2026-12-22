import { readFileSync } from "node:fs";
import { createOwner, subscribe } from "./accounts";
import { dig } from "./api";
import { TEST_PASSWORD, expect, test, type Real } from "./fixtures";
import { givePlan, planCard, tail } from "./journey";
import { emailsTo, fileNamePart } from "./outbox";
import { adminToken, archivePlan, createPlan } from "./platform";
import { open, refreshPrices, signIn } from "./ui";

/**
 * Languages: an account made in Portuguese gets its email in Portuguese; when the person changes to Japanese the next
 * email comes in Japanese; a plan with translations shows them and one without shows its original name. And the owner of
 * the platform rewrites a notice, the next email brings the new text, and then the original one comes back.
 */

/** Waits for a new email to the address whose text (or file name, which carries the subject) has `text`. */
async function waitForEmail(
  real: Real,
  address: string,
  before: ReadonlySet<string>,
  text: string,
): Promise<void> {
  await expect
    .poll(
      () =>
        emailsTo(real.settings.outboxDir, address)
          .filter((file) => !before.has(file))
          .some((file) => file.includes(text) || readFileSync(file, "utf8").includes(text)),
      { timeout: 30_000 },
    )
    .toBe(true);
}

test.describe("an account in Portuguese", () => {
  test.use({ locale: "pt-BR" });

  test("gets its email in Portuguese, changes to Japanese, and reads the plans in its language", async ({
    page,
    real,
  }) => {
    const end = tail();
    const [inPortuguese, inJapanese] = [`Crescer ${end}`, `成長${end}`];
    const translated = await createPlan(real, {
      label: "words",
      prices: [{ amount: 1900, interval: "month" }],
    });
    const plain = await createPlan(real, {
      label: "plain",
      prices: [{ amount: 2300, interval: "month" }],
    });
    const edited = await real.api.call(`/plan/edit?id=${translated.id}`, {
      method: "PUT",
      token: await adminToken(real),
      body: { translations: { "pt-BR": { name: inPortuguese }, ja: { name: inJapanese } } },
    });
    expect(edited.status).toBe(200);

    // The sign-up, all in the language of the browser
    const email = real.email();
    await open(page, "/register");
    await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
    await page.getByLabel("Nome", { exact: true }).fill("Paula");
    await page.getByLabel("Sobrenome").fill("Pessoa");
    await page.getByLabel("E-mail", { exact: true }).fill(email);
    await page.getByLabel("Senha", { exact: true }).fill(TEST_PASSWORD);
    await page.getByLabel(/Aceito os termos de serviço/).check();
    await page.getByLabel(/Aceito a política de privacidade/).check();
    const none = real.emailsBefore(email);
    await page.getByRole("button", { name: "Criar conta" }).click();
    await expect(page.getByRole("heading", { name: "Confira seu e-mail" })).toBeVisible();
    await waitForEmail(real, email, none, fileNamePart("Confirme sua conta", 40));
    await open(page, await real.linkFor(email, /\/confirm\//, none));
    await expect(page.getByRole("heading", { name: "Sua conta está confirmada" })).toBeVisible();

    await open(page, "/sign-in");
    await page.getByLabel("E-mail", { exact: true }).fill(email);
    await page.getByLabel("Senha", { exact: true }).fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Entrar", exact: true }).click();
    await expect(page).toHaveURL(/\/welcome$/);
    await page.getByLabel("Nome da empresa").fill(`Estúdio ${end}`);
    await page.getByRole("button", { name: "Criar empresa" }).click();
    await expect(page).not.toHaveURL(/\/welcome/);
    await refreshPrices(page);
    await open(page, "/billing/plans");
    await expect(planCard(page, translated.code)).toContainText(inPortuguese);
    await expect(planCard(page, plain.code)).toContainText(plain.name);

    // Japanese from now on: the screens at once, and the next email too
    await open(page, "/account/preferences");
    await page.getByRole("combobox", { name: "Idioma" }).click();
    await page.getByRole("option", { name: "日本語" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "ja");
    await expect(page.getByRole("combobox", { name: "言語" })).toBeVisible();
    const { access } = await real.api.signIn(email, TEST_PASSWORD);
    const companies = await real.api.checked("/me/organizations", { token: access });
    const orgId = String(dig(companies.body, "data", 0, "organization_id"));
    const before = real.emailsBefore(email);
    await givePlan(real, orgId, translated);
    await waitForEmail(real, email, before, `${inJapanese} プランを無料でご利用いただけます`);
    await open(page, "/billing");
    await expect(page.getByTestId("subscription-gift")).toContainText(
      `${inJapanese}プランを無料でご利用中です`,
    );
    await open(page, "/billing/plans");
    await expect(planCard(page, plain.code)).toContainText(plain.name);
    await archivePlan(real, translated);
    await archivePlan(real, plain);
  });
});

test("a notice with a new text goes out with it, and then with the original one again", async ({
  page,
  real,
}) => {
  const CODE = "SUBSCRIPTION_ACTIVATED";
  const plan = await createPlan(real, {
    label: "notice",
    prices: [{ amount: 1200, interval: "month" }],
  });
  const token = await adminToken(real);
  const versions = await real.api.call(`/Notification/get_all?code=${CODE}&language=en`, { token });
  const rows = dig(versions.body, "data");
  const id = (Array.isArray(rows) ? (rows as unknown[]) : [])
    .filter((row) => dig(row, "code") === CODE && dig(row, "language") === "en")
    .map((row) => Number(dig(row, "id")))[0];
  if (id === undefined) throw new Error("The notice is not in the backend");

  /** A company buys the plan: the words of the email it gets have to be `text`. */
  const buyAndRead = async (text: string) => {
    const owner = await createOwner(real, "Notice Co");
    const before = real.emailsBefore(owner.email);
    await subscribe(real.api, owner, { code: plan.code, priceId: plan.priceIds[0] ?? 0 });
    await waitForEmail(real, owner.email, before, text);
  };

  const mark = `hooray-${tail()}`;
  const admin = real.settings.superAdmin;
  await signIn(page, admin.email, admin.password);
  const state = page.getByTestId("notice-customized");
  try {
    await open(page, `/platform/notification/${id}`);
    await page.getByLabel("Subject", { exact: true }).fill(`${mark} `);
    await page.getByRole("button", { name: "Add {plan}" }).first().click();
    await expect(page.getByLabel("Subject", { exact: true })).toHaveValue(`${mark} {plan}`);
    await page.getByRole("button", { name: "Save this version" }).click();
    await expect(page.getByText("Version saved: English", { exact: true })).toBeVisible();
    await expect(state).toContainText("Text changed by you");
    await buyAndRead(fileNamePart(`${mark} ${plan.name}`, 25));

    await page.getByRole("button", { name: "Back to the original text" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Use the original text" }).click();
    await expect(state).toHaveCount(0);
    await buyAndRead(fileNamePart(`Your ${plan.name} plan is active`, 25));
  } finally {
    // The notice is of the whole platform: when the test failed halfway, the original text comes back anyway
    await real.api.call(`/Notification/restore?id=${id}`, {
      method: "POST",
      token: await adminToken(real),
      body: {},
    });
    await archivePlan(real, plan);
  }
});
