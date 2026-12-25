import { afterEach, describe, expect, it, vi } from "vitest";
import { productionEnv } from "../../../../test/helpers";
import { resetConfigForTests } from "@/lib/config/server";
import { createSessionData } from "@/lib/session/payload";
import { resetTenshiForTests } from "@/lib/tenshi/server";
import { getBranding } from "./branding";

vi.mock("server-only", () => ({}));
vi.mock("next-intl/server", () => ({ getLocale: () => Promise.resolve("es") }));

const fetchMock = vi.fn<(input: URL | string, init?: RequestInit) => Promise<Response>>();
const session = () => createSessionData({ accessToken: "at-1", refreshToken: "rt-1" }, Date.now());
const wire = (plan: Record<string, unknown>) => ({
  mode: "basic",
  level: "none",
  applied: false,
  features: { branding: false, white_label: false },
  name: "Taller Rivera",
  limits: {
    logo: { max_bytes: 524288, min_pixels: 64, max_pixels: 2048, content_types: ["image/png"] },
    slug: { min_length: 3, max_length: 40, wait_days: 90 },
    accent: { min_contrast: 4.5 },
  },
  ...plan,
});
const answer = (data: unknown) =>
  Response.json({ status: { id: 1, message: "m", http_code: 200 }, data, info: null });

afterEach(() => {
  resetConfigForTests();
  resetTenshiForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("getBranding", () => {
  it("says the plan by its name, and never by its code", async () => {
    for (const [name, value] of Object.entries(productionEnv())) vi.stubEnv(name, value);
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockResolvedValueOnce(answer(wire({ plan: "free", plan_name: " Gratis " })));
    const named = await getBranding(session());
    expect(named.ok && named.value.plan).toBe("Gratis");
    // A backend that does not send the name: the screen says "your plan", not "free"
    fetchMock.mockResolvedValueOnce(answer(wire({ plan: "free" })));
    const unnamed = await getBranding(session());
    expect(unnamed.ok && unnamed.value.plan).toBeNull();
  });
});
