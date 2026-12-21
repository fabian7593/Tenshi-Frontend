import { crc32, deflateSync } from "node:zlib";
import { createOwner, subscribe } from "./accounts";
import { expect, test } from "./fixtures";
import { createPlan, type PlanFixture } from "./platform";
import { open, otherDevice, refreshPrices, signIn } from "./ui";

/** A real PNG of one color and a square size: the backend reads its type and pixels, the browser draws it. */
function png(side: number): Buffer {
  const chunk = (type: string, data: Buffer): Buffer => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(side, 0);
  header.writeUInt32BE(side, 4);
  header[8] = 8;
  header[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(side * 3, 0x55)]);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(Buffer.concat(Array.from({ length: side }, () => row)))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

let plan: PlanFixture | null = null;

/** A plan with the brand features: made once for the worker. */
async function brandPlan(real: Parameters<typeof createPlan>[0]): Promise<PlanFixture> {
  plan ??= await createPlan(real, {
    label: "brand",
    prices: [{ amount: 4900, interval: "month" }],
    features: ["branding", "white_label"],
    limits: { client_workspaces: 3 },
  });
  return plan;
}

test("a company on a plan with white label saves its brand and wears it on its own sign-in page", async ({
  page,
  browser,
  real,
}) => {
  const fixture = await brandPlan(real);
  const owner = await createOwner(real, "Brand Co");
  await subscribe(real.api, owner, { code: fixture.code, priceId: fixture.priceIds[0] ?? 0 });
  await signIn(page, owner.email, owner.password);
  await refreshPrices(page);
  await open(page, "/org/brand");
  await expect(page.getByTestId("brand-form")).toBeVisible();

  // A color that is not readable on both themes is refused by the backend, on its own field
  await page.getByText("Write the code of the color").click();
  await page.getByLabel("Color code", { exact: true }).fill("#ffee00");
  await page.getByRole("button", { name: "Save brand" }).click();
  await expect(page.getByText("not readable enough on one of the themes")).toBeVisible();

  const slug =
    `brand-${real.settings.runId}-${Math.random().toString(36).slice(2, 6)}`.toLowerCase();
  await page.getByLabel("Display name", { exact: true }).fill("Brand Studio");
  await page.getByLabel("Color code", { exact: true }).fill("#2563eb");
  await page.getByRole("textbox", { name: "Address" }).fill(slug);
  await page.getByTestId("logo-input").setInputFiles({
    name: "logo.png",
    mimeType: "image/png",
    buffer: png(128),
  });
  await expect(page.getByTestId("logo-current")).toBeVisible();
  await page.getByRole("button", { name: "Save brand" }).click();
  await expect(page.getByText("Brand saved.").first()).toBeVisible();

  // The shell wears it
  await open(page, "/org/members");
  await expect(page.locator("aside").getByText("Brand Studio").first()).toBeVisible();

  // The sign-in page of the company, for anybody, with the logo through the web
  const visitor = await otherDevice(browser, real.settings.webOrigin);
  await visitor.goto(`/o/${slug}/sign-in`);
  await expect(visitor.getByTestId("branded-panel")).toContainText("Brand Studio");
  await expect(visitor.getByTestId("branded-logo")).toHaveAttribute("src", /^\/brand\/logo\//);
  expect(
    await visitor
      .getByTestId("branded-logo")
      .evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0),
  ).toBe(true);
  // An address that does not exist is the normal page
  await visitor.goto("/o/there-is-no-such-company/sign-in");
  await expect(visitor.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(visitor.getByTestId("branded-panel")).toHaveCount(0);
  await visitor.context().close();

  // The logo comes off
  await open(page, "/org/brand");
  await page.getByRole("button", { name: "Remove logo" }).click();
  await expect(page.getByTestId("logo-current")).toHaveCount(0);
});

test("a company on a plan without the brand sees what is missing and can go to change plan", async ({
  page,
  real,
}) => {
  const owner = await createOwner(real, "Plain Co");
  await signIn(page, owner.email, owner.password);
  await open(page, "/org/brand");
  const block = page.getByTestId("plan-block");
  await expect(block).toContainText("does not include your own brand");
  await block.getByRole("link", { name: "Change plan" }).click();
  await expect(page).toHaveURL(/\/billing/);
});
