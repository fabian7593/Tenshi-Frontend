import { dig, type Backend } from "./api";
import { createOwner } from "./accounts";
import { expect, test } from "./fixtures";
import { signIn } from "./ui";

/**
 * The IP of the visitor travels from the web to the backend with the key they share (`SERVER.TRUSTED_CLIENT_IP`). The
 * backend keeps the IP of every sign-in in the list of sessions (`GET /me/sessions`, `ip_address`): that is where the test
 * reads what the backend recorded. It needs `TENSHI_TRUSTED_PROXY_KEY` in the settings file, with the backend option on.
 */
const VISITOR = "198.51.100.23";

async function sessionIps(api: Backend, token: string): Promise<string[]> {
  const list = await api.call("/me/sessions?size=100", { token });
  const rows = dig(list.body, "data");
  return Array.isArray(rows)
    ? rows.map((row) => String(dig(row, "ip_address") ?? "")).filter((ip) => ip !== "")
    : [];
}

test("the backend records the IP the web forwarded, not the address of the web", async ({
  browser,
  real,
  guard,
}) => {
  test.skip(
    real.settings.trustedProxyKey === null,
    "TENSHI_TRUSTED_PROXY_KEY is not in the settings file",
  );
  const owner = await createOwner(real, "Visitor IP Co");
  // A visitor behind one reverse proxy: the proxy wrote the IP as the last entry of X-Forwarded-For (hops = 1). The first
  // entry is written by the visitor and is never believed
  const context = await browser.newContext({
    baseURL: real.settings.webOrigin,
    extraHTTPHeaders: { "x-forwarded-for": `203.0.113.250, ${VISITOR}` },
  });
  guard.watch(context);
  const page = await context.newPage();
  await signIn(page, owner.email, owner.password);
  await context.close();

  const ips = await sessionIps(real.api, owner.token);
  expect(ips).toContain(VISITOR);
  expect(ips).not.toContain("203.0.113.250");
});

test("a call that reaches the backend without the key cannot make up an IP", async ({ real }) => {
  test.skip(
    real.settings.trustedProxyKey === null,
    "TENSHI_TRUSTED_PROXY_KEY is not in the settings file",
  );
  const owner = await createOwner(real, "Forged IP Co");
  const login = async (extra: Record<string, string>) =>
    fetch(`${real.settings.apiUrl}/auth/login`, {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "x-api-key": real.settings.apiKey,
        ...extra,
      },
      body: JSON.stringify({ email: owner.email, password: owner.password }),
    });

  // Someone who calls the backend directly, with a made-up IP: with no key, or with a wrong one, it is not believed
  expect((await login({ "x-client-ip": "192.0.2.66" })).status).toBe(200);
  expect((await login({ "x-client-ip": "192.0.2.67", "x-proxy-key": "not-the-key" })).status).toBe(
    200,
  );
  // Only the web (or whoever holds the key) is believed
  const key = real.settings.trustedProxyKey ?? "";
  expect((await login({ "x-client-ip": "192.0.2.68", "x-proxy-key": key })).status).toBe(200);

  const ips = await sessionIps(real.api, owner.token);
  expect(ips).not.toContain("192.0.2.66");
  expect(ips).not.toContain("192.0.2.67");
  expect(ips).toContain("192.0.2.68");
});
