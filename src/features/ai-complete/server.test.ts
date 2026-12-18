import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionContext } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import { makeContext } from "../../../test/helpers";

const mocks = vi.hoisted(() => {
  const now: { context: unknown } = { context: null };
  return Object.assign(now, { request: vi.fn(), features: vi.fn() });
});
vi.mock("server-only", () => ({}));
vi.mock("@/lib/i18n/backend-language", () => ({
  languageHeader: () => Promise.resolve({ "accept-language": "en" }),
}));
vi.mock("@/features/auth/server", () => ({
  requireContext: () => Promise.resolve({ session: { at: "token" }, context: mocks.context }),
}));
vi.mock("@/features/ai/server", () => ({
  getAiFeatures: mocks.features,
}));
vi.mock("@/features/credits/server", async () => await import("@/features/credits/access"));
vi.mock("@/lib/tenshi", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  tenshi: () => ({ request: mocks.request }),
}));

import { completeFormAction } from "./actions/complete";
import { aiOfferOf } from "./server";

const KEY = "crm.lead";
const person = (keys: readonly string[], modules: readonly string[] = ["ai"]): SessionContext =>
  makeContext({
    permissions: new Map(keys.map((key) => [key, "all"] as const)),
    modules: new Set(modules),
  });
const ALL = ["ai.create", "ai.get_all"];
const FORMS = [
  {
    key: KEY,
    charged: true,
    languages: ["en", "es"],
    fields: [
      { name: "greeting", type: "text", translatable: true, max_length: 20 },
      { name: "priority", type: "choice", options: ["low", "high"] },
    ],
  },
  {
    key: "notice.everybody",
    charged: false,
    languages: ["en"],
    fields: [{ name: "greeting", type: "text" }],
  },
];
/** The backend of the test: the forms, and the proposal it answers. */
const backend = (proposal: Record<string, unknown>, more: Record<string, unknown> = {}) => {
  mocks.request.mockImplementation((call: { path: string }) =>
    Promise.resolve({
      ok: true,
      value: {
        data: call.path === "/ai/forms" ? FORMS : { proposal, credits: 4, ...more },
      },
    }),
  );
};
const sent = () =>
  mocks.request.mock.calls
    .map(([call]) => call as { path: string; body?: unknown })
    .find((call) => call.path.endsWith("/complete"));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.context = person(ALL);
  mocks.features.mockResolvedValue({ ok: true, value: { pieces: { complete: "on" } } });
  backend({ greeting: { en: "Hello", es: "Hola" }, priority: "high" });
});

describe("asking for a proposal", () => {
  it("sends only the fields of the form and keeps only what the form could have", async () => {
    backend({
      greeting: { en: "Hello", es: "A greeting that is far too long", fr: "Salut" },
      priority: "urgent",
      owner: "somebody",
    });
    const state = await completeFormAction(KEY, "  Greet Ana ", {
      greeting: { en: "Hi" },
      password: "secret",
    });
    expect(sent()).toMatchObject({
      path: "/ai/forms/crm.lead/complete",
      body: { description: "Greet Ana", values: { greeting: { en: "Hi" } } },
    });
    expect(JSON.stringify(sent())).not.toContain("secret");
    expect(state).toEqual({ ok: true, proposal: { greeting: { en: "Hello" } }, credits: null });
  });

  it("says the credits it spent where there is a wallet", async () => {
    mocks.context = person(ALL, ["ai", "credits"]);
    expect(await completeFormAction(KEY, "Greet Ana", {})).toMatchObject({ credits: 4 });
  });

  it("says no credits for a form of the platform, which the platform pays", async () => {
    mocks.context = person(ALL, ["ai", "credits"]);
    const state = await completeFormAction("notice.everybody", "Greet Ana", {});
    expect(state).toMatchObject({ ok: true, credits: null });
  });

  it("asks nothing for who may not, for another form, or without a description", async () => {
    mocks.context = person(["ai.get_all"]);
    expect(await completeFormAction(KEY, "Greet Ana", {})).toMatchObject({ ok: false });
    mocks.context = person(ALL);
    expect(await completeFormAction("crm.other", "Greet Ana", {})).toMatchObject({ ok: false });
    expect(await completeFormAction("../users", "Greet Ana", {})).toMatchObject({ ok: false });
    expect(await completeFormAction(KEY, "   ", {})).toMatchObject({ ok: false });
    expect(await completeFormAction(KEY, "a".repeat(4001), {})).toMatchObject({ ok: false });
    expect(sent()).toBeUndefined();
  });

  it("answers why the backend refused, as a code and never its words", async () => {
    mocks.request.mockImplementation((call: { path: string }) =>
      Promise.resolve(
        call.path === "/ai/forms"
          ? { ok: true, value: { data: FORMS } }
          : {
              ok: false,
              error: {
                kind: "http",
                status: 402,
                requestId: "r",
                body: { data: { reason: "insufficient_credits" }, info: "INTERNAL words" },
              },
            },
      ),
    );
    const state = await completeFormAction(KEY, "Greet Ana", {});
    expect(state).toMatchObject({ ok: false, view: { reason: "insufficient_credits" } });
    expect(JSON.stringify(state)).not.toContain("INTERNAL");
  });
});

describe("the offer of a page", () => {
  const session = { at: "token" } as SessionData;
  const offer = (key = KEY) => aiOfferOf(session, mocks.context as SessionContext, key);

  it("is the form, with whether it uses credits", async () => {
    expect(await offer()).toMatchObject({ kind: "on", paid: false, form: { key: KEY } });
    mocks.context = person(ALL, ["ai", "credits"]);
    expect(await offer()).toMatchObject({ kind: "on", paid: true });
  });

  it("has the forms of the platform without a plan and without credits", async () => {
    mocks.context = person(ALL, ["ai", "credits"]);
    mocks.features.mockResolvedValue({ ok: true, value: { pieces: { complete: "not_in_plan" } } });
    expect(await offer("notice.everybody")).toMatchObject({ kind: "on", paid: false });
    expect(await offer("crm.other")).toEqual({ kind: "not_in_plan" });
  });

  it("says when another plan has it, and nothing when it is off, unknown or not for this person", async () => {
    mocks.features.mockResolvedValue({ ok: true, value: { pieces: { complete: "not_in_plan" } } });
    // What the backend answers then: the 403 of the plan
    mocks.request.mockResolvedValue({ ok: false, error: { kind: "network" } });
    expect(await offer()).toEqual({ kind: "not_in_plan" });
    mocks.features.mockResolvedValue({ ok: true, value: { pieces: { complete: "off" } } });
    expect(await offer()).toBeNull();
    mocks.features.mockResolvedValue({ ok: false, error: { kind: "network" } });
    expect(await offer()).toBeNull();
    mocks.features.mockResolvedValue({ ok: true, value: { pieces: { complete: "on" } } });
    backend({});
    expect(await offer("crm.other")).toBeNull();
    mocks.features.mockClear();
    mocks.context = person([]);
    expect(await offer()).toBeNull();
    expect(mocks.features).not.toHaveBeenCalled();
  });
});
