import { expect, test } from "@playwright/test";
import { E2E } from "./env";
import { USERS, alerts, configureOAuth, open, resetMock, signIn } from "./helpers";
import { TEST_PASSWORD } from "./mock-backend/users";

/** The social sign-in and the link of a provider against the mock backend (Tenshi 2.1: ADR 0023). */
const INVITATION_PATH = "/accept-invitation/inv-unproven-token-abcdefghij";
const INVITED = "ivan.invited@example.com";

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("the buttons", () => {
  test("the providers come from the capabilities: a project's own one gets a generic icon and a label", async ({
    page,
  }) => {
    await open(page, "/sign-in");
    const google = page.getByRole("link", { name: "Continue with Google" });
    const keycloak = page.getByRole("link", { name: "Continue with Keycloak" });
    await expect(google).toHaveAttribute("href", "/oauth/google/start");
    await expect(keycloak).toHaveAttribute("href", "/oauth/keycloak/start");
    // Google has its own mark; the unknown provider has the generic key of the icon set
    await expect(google.locator("svg.lucide")).toHaveCount(0);
    await expect(google.locator("svg")).toHaveCount(1);
    await expect(keycloak.locator("svg.lucide-key-round")).toHaveCount(1);
  });

  test("register and the invitation page offer the same buttons and come back to themselves", async ({
    page,
  }) => {
    await open(page, "/register");
    await expect(page.getByText("or", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Continue with GitHub" })).toHaveAttribute(
      "href",
      "/oauth/github/start?return=%2Fregister",
    );
    await open(page, INVITATION_PATH);
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(
      page.getByRole("heading", { name: "You were invited to Acme Inc." }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Continue with Google" })).toHaveAttribute(
      "href",
      "/oauth/google/start?return=%2Fwelcome",
    );
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  });

  test("a provider the backend does not list has no address, and neither has an invented name", async ({
    request,
  }) => {
    for (const path of [
      "/oauth/linkedin/start",
      "/oauth/not-a-provider/start",
      "/oauth/link/start",
    ]) {
      const response = await request.get(`${E2E.webOrigin}${path}`, { maxRedirects: 0 });
      expect(response.status(), path).toBe(404);
    }
  });
});

test.describe("sign in with a provider", () => {
  test("goes through the provider and lands signed in", async ({ page }) => {
    await open(page, "/sign-in");
    await page.getByRole("link", { name: "Continue with Google" }).click();
    // The first page is of the project: what says they are in is their menu
    await expect(page).not.toHaveURL(/\/(sign-in|oauth)/);
    await expect(page.getByRole("button", { name: /^Menu of / })).toBeVisible();
  });

  test("a code started in another browser (another client_state) is refused with a notice", async ({
    page,
    request,
  }) => {
    await configureOAuth(request, { foreign: true });
    await open(page, "/sign-in");
    await page.getByRole("link", { name: "Continue with Google" }).click();
    await expect(page).toHaveURL(/\/sign-in\?oauth=invalid_code/);
    await expect(alerts(page)).toContainText("The link expired or was already used");
  });

  test("each code of the closed list shows its own text, and any other code the generic one", async ({
    page,
    request,
  }) => {
    const cases: [string, string, string][] = [
      ["access_denied", "/sign-in", "You cancelled the sign-in"],
      ["email_not_verified", "/sign-in", "has not verified your email"],
      ["account_disabled", "/sign-in", "suspended or closed"],
      ["unknown_provider", "/sign-in", "not available right now"],
      ["provider_error", "/sign-in", "We could not sign you in with that provider"],
      ["<script>alert(1)</script>", "/sign-in", "We could not sign you in with that provider"],
    ];
    for (const [code, path, text] of cases) {
      await configureOAuth(request, { error: code });
      await open(page, path);
      await page.getByRole("link", { name: "Continue with Google" }).click();
      await expect(alerts(page), code).toContainText(text);
      expect(await page.locator("body").innerText()).not.toContain("script>");
    }
  });

  test("an unknown ?oauth= on any page is the generic text, never what the address says", async ({
    page,
  }) => {
    for (const path of ["/sign-in", "/register"]) {
      await open(page, `${path}?oauth=Evil%20text%20from%20the%20address`);
      await expect(alerts(page)).toContainText("We could not sign you in with that provider");
      expect(await page.locator("body").innerText()).not.toContain("Evil text");
    }
  });

  test("from register, a refusal comes back to register with its text", async ({
    page,
    request,
  }) => {
    await configureOAuth(request, { error: "signup_disabled" });
    await open(page, "/register");
    await page.getByRole("link", { name: "Continue with GitHub" }).click();
    await expect(page).toHaveURL(/\/register\?oauth=signup_disabled/);
    await expect(alerts(page)).toContainText("New accounts cannot be created with a provider");
  });

  test("from the invitation page, the person ends on the invitations that wait for their email", async ({
    page,
    request,
  }) => {
    await configureOAuth(request, { user: INVITED });
    await open(page, INVITATION_PATH);
    await page.getByRole("link", { name: "Continue with Google" }).click();
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(page.getByTestId("my-invitation")).toHaveCount(2);
    await expect(page.getByTestId("my-invitation").first()).toContainText("Acme Inc.");
  });

  test("from the invitation page, a refusal comes back to the invitation", async ({
    page,
    request,
  }) => {
    await configureOAuth(request, { error: "access_denied" });
    await open(page, INVITATION_PATH);
    await page.getByRole("link", { name: "Continue with Google" }).click();
    await expect(page).toHaveURL(/\/welcome\?oauth=access_denied/);
    await expect(alerts(page)).toContainText("You cancelled the sign-in");
    await expect(
      page.getByRole("heading", { name: "You were invited to Acme Inc." }),
    ).toBeVisible();
  });
});

test.describe("connect a provider", () => {
  const connected = "/account/connected";

  test("connect GitHub: the return confirms the link and the list shows it", async ({ page }) => {
    await signIn(page, USERS.client);
    await open(page, connected);
    await expect(page.getByRole("button", { name: "Connect Keycloak" })).toBeVisible();
    await page.getByRole("button", { name: "Connect GitHub" }).click();
    await expect(page).toHaveURL(/\/account\/connected\?connected=github/);
    await expect(page.getByText("You connected GitHub.")).toBeVisible();
    const list = page.getByRole("list", { name: "Connected accounts" });
    await expect(list).toContainText("GitHub");
    await expect(list).toContainText(USERS.client);
    await expect(page.getByRole("button", { name: "Connect GitHub" })).toHaveCount(0);
  });

  test("a notice of success is only believed for a provider the account really has", async ({
    page,
  }) => {
    await signIn(page, USERS.client);
    await open(page, `${connected}?connected=github`);
    await expect(page.getByText("You connected")).toHaveCount(0);
  });

  test("a link code of another session is refused with the text of its code, nothing is linked", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.client);
    // Another session of the same account starts a link and sends the callback address to this browser
    const login = await request.post(`${E2E.mockUrl}/auth/login`, {
      headers: { "x-api-key": E2E.apiKey },
      data: { email: USERS.client, password: TEST_PASSWORD },
    });
    const other = (await login.json()) as { data: { access_token: string } };
    const started = await request.post(`${E2E.mockUrl}/auth/oauth/github/link`, {
      headers: { "x-api-key": E2E.apiKey, authorization: `Bearer ${other.data.access_token}` },
      data: {},
    });
    const authorization = ((await started.json()) as { data: { authorization_url: string } }).data
      .authorization_url;
    const provider = await request.get(authorization, { maxRedirects: 0 });
    const callback = provider.headers().location ?? "";
    expect(callback).toContain("mode=link");
    await page.goto(callback);
    await expect(page).toHaveURL(/\/account\/connected\?oauth=link_session_mismatch/);
    await expect(alerts(page)).toContainText("started from another session");
    await expect(page.getByRole("button", { name: "Connect GitHub" })).toBeVisible();
    expect(await page.locator("body").innerText()).not.toContain("INTERNAL-ONLY");
  });

  test("a refusal of the provider during a link comes back to the connected accounts", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.client);
    await configureOAuth(request, { error: "identity_in_use" });
    await open(page, connected);
    await page.getByRole("button", { name: "Connect GitHub" }).click();
    await expect(page).toHaveURL(/\/account\/connected\?oauth=identity_in_use/);
    await expect(alerts(page)).toContainText("already belongs to another user");
  });

  test("a link code that is used twice, or without a session, never reaches the login exchange", async ({
    page,
  }) => {
    // Without a session the return of a link goes to sign-in
    await page.goto(`${E2E.webOrigin}/oauth/callback?code=lk-whatever&mode=link&provider=github`);
    await expect(page).toHaveURL(/\/sign-in/);
    // With a session but a code the backend does not know: the text of invalid_code
    await signIn(page, USERS.client);
    await page.goto(`${E2E.webOrigin}/oauth/callback?code=lk-whatever&mode=link&provider=github`);
    await expect(page).toHaveURL(/\/account\/connected\?oauth=invalid_code/);
    await expect(alerts(page)).toContainText("The link expired or was already used");
  });
});
