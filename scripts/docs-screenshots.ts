import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { PNG } from "pngjs";
import { createMockBackend } from "../e2e/mock-backend/server";
import { TEST_PASSWORD } from "../e2e/mock-backend/users";
import { E2E } from "../e2e/env";
import { galleryHash, GALLERY_DIR, MANIFEST } from "./cli/docs";
import { compareImages, describeComparison, type RawImage } from "./cli/gallery-compare";

/**
 * The gallery of templates: a screenshot per template, mobile navigation, device, theme and screen, taken with Playwright
 * against the mock backend and `next dev` (one server per template and navigation: the layout is read at start).
 * `npm run tf -- docs screenshots`. Needs PLAYWRIGHT_BROWSERS_PATH; it never downloads a browser.
 *
 * With `--compare` it writes nothing in the repository: the screenshots go to a temporary folder and are compared with the
 * ones of the gallery with a tolerance (`scripts/cli/gallery-compare.ts`); the folder is deleted at the end.
 */

const TEMPLATES = ["neon", "halo", "ink"] as const;
const NAVIGATIONS = ["tabs", "drawer"] as const;
const THEMES = ["dark", "light"] as const;
const DEVICES = {
  desktop: { width: 1440, height: 900 },
  phone: { width: 390, height: 844 },
} as const;
const SCREENS = [
  { name: "sign-in", path: "/sign-in", signedIn: false },
  { name: "users", path: "/platform/users", signedIn: true },
] as const;

const WEB_PORT = 3320;
const MOCK_PORT = 4011;
const ORIGIN = `http://localhost:${WEB_PORT}`;
const MOCK_URL = `http://127.0.0.1:${MOCK_PORT}`;
const USER = "sam.super@example.com";
const root = process.cwd();
const shots: string[] = [];
const compare = process.argv.includes("--compare");
/** Where the screenshots are written: the gallery, or a temporary folder when only comparing. */
const outDir = compare ? mkdtempSync(join(tmpdir(), "tenshi-gallery-")) : join(root, GALLERY_DIR);

function readPng(path: string): RawImage {
  const png = PNG.sync.read(readFileSync(path));
  return { width: png.width, height: png.height, data: png.data };
}

function stop(child: ChildProcess): void {
  if (child.pid === undefined) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  } else child.kill("SIGTERM");
}

async function waitFor(url: string, child: ChildProcess): Promise<void> {
  const end = Date.now() + 120_000;
  while (Date.now() < end) {
    if (child.exitCode !== null) throw new Error("next dev stopped before it was ready");
    try {
      if ((await fetch(url)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((done) => setTimeout(done, 1000));
  }
  throw new Error(`${url} did not answer in time`);
}

/** Its own build folder per combination: the dev cache would keep the configuration of the first one. */
const distDirOf = (template: string, navigation: string): string =>
  `.next-shots-${template}-${navigation}`;

function startWeb(template: string, navigation: string): ChildProcess {
  return spawn(
    process.execPath,
    [join(root, "node_modules/next/dist/bin/next"), "dev", "-p", String(WEB_PORT)],
    {
      stdio: "ignore",
      env: {
        ...process.env,
        NEXT_TELEMETRY_DISABLED: "1",
        TENSHI_FRONTEND_DIST_DIR: distDirOf(template, navigation),
        TENSHI_FRONTEND__BRAND__TEMPLATE: template,
        TENSHI_FRONTEND__LAYOUT__MOBILE_NAVIGATION: navigation,
        TENSHI_API_URL: MOCK_URL,
        TENSHI_API_KEY: E2E.apiKey,
        TENSHI_FRONTEND_SESSION_KEYS: E2E.sessionKeys,
        TENSHI_FRONTEND_ORIGIN: ORIGIN,
        TENSHI_API_TIMEOUT_MS: "5000",
        TENSHI_FRONTEND_LOG_LEVEL: "error",
      },
    },
  );
}

async function signIn(page: Page): Promise<void> {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(USER);
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/sign-in"), { timeout: 60_000 });
}

async function shoot(page: Page, name: string): Promise<void> {
  // The "N" badge of `next dev` is not part of the product
  await page.addStyleTag({ content: "nextjs-portal{display:none !important}" });
  await page.waitForTimeout(500);
  const file = `${name}.png`;
  await page.screenshot({ path: join(outDir, file) });
  shots.push(file);
  console.log(`  ${file}`);
}

async function takeCombination(
  browser: Browser,
  template: string,
  navigation: string,
): Promise<void> {
  for (const [device, size] of Object.entries(DEVICES)) {
    for (const theme of THEMES) {
      const context: BrowserContext = await browser.newContext({
        baseURL: ORIGIN,
        viewport: size,
        isMobile: device === "phone",
        hasTouch: device === "phone",
        colorScheme: theme,
        locale: "en-US",
      });
      await context.addCookies([{ name: "tenshi_theme", value: theme, url: ORIGIN }]);
      const page = await context.newPage();
      page.setDefaultTimeout(60_000);
      const stem = `${template}-${navigation}-${device}-${theme}`;
      await page.goto(SCREENS[0].path);
      await shoot(page, `${stem}-${SCREENS[0].name}`);
      await signIn(page);
      for (const screen of SCREENS.filter((item) => item.signedIn)) {
        await page.goto(screen.path);
        await page.getByRole("heading", { level: 1 }).first().waitFor();
        // The credits and the count of the bell arrive after the page: without them a slow machine draws another header
        for (const id of ["credits-chip", "bell-count"]) {
          await page.getByTestId(id).and(page.locator(":visible")).waitFor();
        }
        await shoot(page, `${stem}-${screen.name}`);
      }
      if (device === "phone" && navigation === "drawer") {
        await page
          .getByRole("button", { name: "Open the menu" })
          .and(page.locator(":visible"))
          .click();
        await page.getByRole("dialog").waitFor();
        await shoot(page, `${stem}-menu`);
      }
      await context.close();
    }
  }
}

mkdirSync(outDir, { recursive: true });
// `next dev` with its own build folder writes that folder into tsconfig.json and may touch next-env.d.ts: both are put
// back as they were when the gallery is done
const KEPT = ["tsconfig.json", "next-env.d.ts"].map((file) => {
  const path = join(root, file);
  return { path, text: existsSync(path) ? readFileSync(path, "utf8") : null };
});
const mock = createMockBackend({ apiKey: E2E.apiKey, webOrigin: ORIGIN });
await mock.listen(MOCK_PORT);
const browser = await chromium.launch();
let failed = false;
try {
  for (const template of TEMPLATES) {
    for (const navigation of NAVIGATIONS) {
      console.log(`${template} + ${navigation}`);
      const web = startWeb(template, navigation);
      try {
        await waitFor(`${ORIGIN}/api/health`, web);
        await takeCombination(browser, template, navigation);
      } finally {
        stop(web);
        await new Promise((done) => setTimeout(done, 1500));
        rmSync(join(root, distDirOf(template, navigation)), { recursive: true, force: true });
      }
    }
  }
  if (compare) {
    const different: string[] = [];
    for (const file of shots.sort()) {
      const kept = join(root, GALLERY_DIR, file);
      const result = existsSync(kept)
        ? compareImages(readPng(kept), readPng(join(outDir, file)))
        : "missing";
      if (result === "missing" || !result.same) different.push(describeComparison(file, result));
    }
    if (different.length > 0) {
      failed = true;
      console.error(
        `${String(different.length)} of ${String(shots.length)} screenshots differ from the gallery:`,
      );
      for (const line of different) console.error(`  ${line}`);
    } else console.log(`The ${String(shots.length)} screenshots match the gallery.`);
  } else {
    const reader = {
      cwd: root,
      files: {
        read: (path: string) => (existsSync(path) ? readFileSync(path, "utf8") : null),
        join,
      },
    };
    writeFileSync(
      join(root, MANIFEST),
      `${JSON.stringify({ hash: galleryHash(reader as Parameters<typeof galleryHash>[0]), files: shots.sort() }, null, 2)}\n`,
    );
    console.log(`Wrote ${shots.length} screenshots and ${MANIFEST}`);
  }
} catch (error) {
  failed = true;
  console.error(error instanceof Error ? error.message : String(error));
} finally {
  if (compare) rmSync(outDir, { recursive: true, force: true });
  await browser.close();
  await mock.close();
  for (const { path, text } of KEPT) if (text !== null) writeFileSync(path, text);
}
process.exitCode = failed ? 1 : 0;
