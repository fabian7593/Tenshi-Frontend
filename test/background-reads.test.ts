import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseEnvironment } from "@/lib/config/schema";
import { resetConfigForTests } from "@/lib/config/server";
import { createSessionData, sealSession } from "@/lib/session/payload";
import { fakeJwt, makeContext, productionEnv } from "./helpers";

const mocks = vi.hoisted(() => ({
  load: vi.fn(),
  request: vi.fn(),
  jar: new Map<string, string>(),
}));

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next/headers", () => ({
  headers: () => Promise.resolve({ get: () => "/app" }),
  cookies: () =>
    Promise.resolve({
      get: (name: string) => (mocks.jar.has(name) ? { value: mocks.jar.get(name) } : undefined),
    }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("@/features/auth/server", async () => await import("@/features/auth/require-context"));
vi.mock("@/features/auth/dal/site-access", () => ({
  loadSessionContext: mocks.load,
  loadGuestContext: mocks.load,
}));
vi.mock("@/lib/tenshi", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  tenshi: () => ({ request: mocks.request }),
}));

const { loadChipAction } = await import("@/features/credits/actions/wallet");
const { unreadCountAction } = await import("@/features/notification/bell-actions");

const TOKEN = fakeJwt({ exp: Math.floor(Date.now() / 1000) + 900 });

beforeEach(() => {
  vi.resetAllMocks();
  resetConfigForTests();
  const env = productionEnv();
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  const parsed = parseEnvironment(env);
  if (!parsed.ok) throw new Error("bad env");
  const data = createSessionData({ accessToken: TOKEN, refreshToken: "r" }, Date.now());
  mocks.jar.clear();
  mocks.jar.set("__Host-tenshi_session", sealSession(data, parsed.config.sessionKeys, Date.now()));
});
afterEach(() => {
  vi.unstubAllEnvs();
});

/**
 * What a page asks by itself, with nobody touching it. When the session changed in another tab while the question was on
 * its way, the backend refuses the old token: taking the person to sign in would lose what they were typing, and their
 * session is alive. The window of the other tab tells them (specs/110, section 20).
 */
describe.each([
  ["the count of the bell", unreadCountAction],
  ["the balance of the top bar", loadChipAction],
])("%s", (_name, ask) => {
  it("is nothing when the token is not good any more, and never takes the person anywhere", async () => {
    mocks.load.mockResolvedValue({ ok: false, error: { kind: "http", status: 401 } });
    expect(await ask()).toBeNull();
  });

  it("is nothing with no session", async () => {
    mocks.jar.clear();
    expect(await ask()).toBeNull();
    expect(mocks.load).not.toHaveBeenCalled();
  });
});

it("the count of the bell is read with the session of now", async () => {
  mocks.load.mockResolvedValue({ ok: true, value: makeContext() });
  mocks.request.mockResolvedValue({ ok: true, value: { data: { unread: 3 } } });
  expect(await unreadCountAction()).toBe(3);
  expect(mocks.request).toHaveBeenCalledWith(expect.objectContaining({ accessToken: TOKEN }));
});
