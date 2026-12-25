import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeJwt, productionEnv } from "../../../../test/helpers";
import { resetConfigForTests } from "@/lib/config/server";
import { createSessionData } from "@/lib/session/payload";
import { resetTenshiForTests } from "@/lib/tenshi/server";
import { changeLead, listLeads, removeLead, sendLead } from "./leads";

vi.mock("next-intl/server", () => ({ getLocale: () => Promise.resolve("en") }));

const asked: { method: string; url: URL; body: unknown }[] = [];
let data: unknown = null;
const session = createSessionData(
  { accessToken: fakeJwt({ exp: 4_000_000_000, sid: "s" }), refreshToken: "r" },
  Date.now(),
  "en",
);

beforeEach(() => {
  asked.length = 0;
  for (const [name, value] of Object.entries(productionEnv())) vi.stubEnv(name, value);
  vi.stubGlobal("fetch", (input: URL | string, init: RequestInit) => {
    asked.push({
      method: init.method ?? "GET",
      url: new URL(input),
      body: typeof init.body === "string" ? JSON.parse(init.body) : null,
    });
    return Promise.resolve(
      Response.json({
        status: { id: 1, message: "m", http_code: 200 },
        data,
        info: null,
        pagination: { page: 1, size: 25, total: 40, total_pages: 2 },
      }),
    );
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  resetConfigForTests();
  resetTenshiForTests();
});

describe("the contacts of the landing", () => {
  it("sends only what was written, with the language of the page", async () => {
    data = { received: true };
    const lead = { kind: "waitlist", email: "a@b.example", name: "", company: "", message: "" };
    const result = await sendLead({ ...lead, website: "" } as never, "ja", "203.0.113.7");
    expect(result.ok).toBe(true);
    expect(asked[0]).toMatchObject({
      method: "POST",
      body: { kind: "waitlist", email: "a@b.example", language: "ja" },
    });
    expect(asked[0]?.url.pathname).toMatch(/\/leads$/);
    expect(asked[0]?.body).not.toHaveProperty("website");
  });

  it("reads the list with the search and the filters, and survives a value it does not know", async () => {
    data = [
      { id: 7, kind: "demo", email: "a@b.example", status: "won", created_date: "2026-12-20" },
      { id: "8", kind: "webinar", email: "c@d.example", status: "vip", created_date: "2026-12-20" },
    ];
    const result = await listLeads(session, { page: 1, size: 25, q: "bakery", status: "won" });
    expect(asked[0]?.url.search).toContain("q=bakery");
    expect(result).toMatchObject({
      ok: true,
      value: {
        total: 40,
        rows: [
          { id: "7", kind: "demo", status: "won", name: "", notes: "" },
          { id: "8", kind: "demo", status: "new" },
        ],
      },
    });
  });

  it("changes and deletes one contact", async () => {
    data = {};
    await changeLead(session, { id: "7", status: "contacted", notes: "" });
    await removeLead(session, "7");
    expect(asked.map(({ method, url }) => `${method} ${url.pathname}${url.search}`)).toEqual([
      expect.stringMatching(/^PUT .*\/leads\/edit\?id=7$/),
      expect.stringMatching(/^DELETE .*\/leads\/delete\?id=7$/),
    ]);
    // Empty notes are sent: it is how they are removed
    expect(asked[0]?.body).toEqual({ status: "contacted", notes: "" });
  });
});
