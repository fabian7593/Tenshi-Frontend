import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeJwt, productionEnv } from "../../../../test/helpers";
import { resetConfigForTests } from "@/lib/config/server";
import { createSessionData } from "@/lib/session/payload";
import { resetTenshiForTests } from "@/lib/tenshi/server";
import { loadEveryClient } from "./clients";

vi.mock("next-intl/server", () => ({ getLocale: () => Promise.resolve("en") }));

const TOTAL = 450;
const asked: string[] = [];
let failsOn: string | null = null;

const row = (index: number) => ({
  id: `ws-${String(index)}`,
  name: `Client ${String(index)}`,
  status: "active",
  transferred: false,
  covered_by_agency: true,
  members: { used: 1, limit: null },
  plan: { code: "pro", name: "Pro" },
  subscription_status: null,
  paused: false,
  paused_reason: null,
  created_date: "2026-11-20T10:30:00.000Z",
});

beforeEach(() => {
  asked.length = 0;
  failsOn = null;
  for (const [name, value] of Object.entries(productionEnv())) vi.stubEnv(name, value);
  vi.stubGlobal("fetch", (input: URL | string) => {
    const { searchParams } = new URL(input);
    const page = Number(searchParams.get("page"));
    const size = Number(searchParams.get("size"));
    asked.push(String(page));
    const status = failsOn === String(page) ? 500 : 200;
    const items = Array.from({ length: TOTAL }, (_, index) => row(index + 1));
    return Promise.resolve(
      Response.json(
        {
          status: { id: 1, message: "m", http_code: status },
          data: {
            totals: {
              clients: TOTAL,
              members: TOTAL,
              by_status: { active: TOTAL, suspended: 0, closed: 0, paused: 0 },
              by_plan: [],
            },
            items: items.slice((page - 1) * size, page * size),
          },
          pagination: { total: TOTAL, page, size, total_pages: Math.ceil(TOTAL / size) },
        },
        { status },
      ),
    );
  });
});
afterEach(() => {
  resetConfigForTests();
  resetTenshiForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const session = () =>
  createSessionData({ accessToken: fakeJwt({}), refreshToken: "r" }, Date.now());

describe("loadEveryClient", () => {
  it("reads every page: a search finds the client that is in the last one", async () => {
    const loaded = await loadEveryClient(session());
    expect(asked).toEqual(["1", "2", "3"]);
    expect(loaded.ok && loaded.value.rows.length).toBe(TOTAL);
    expect(loaded.ok && loaded.value.rows.at(-1)?.name).toBe("Client 450");
  });

  it("says it failed when one page did: never a part as if it were all", async () => {
    failsOn = "2";
    expect((await loadEveryClient(session())).ok).toBe(false);
  });
});
