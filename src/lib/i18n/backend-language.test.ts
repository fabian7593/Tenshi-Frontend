import { describe, expect, it, vi } from "vitest";

const getLocale = vi.hoisted(() => vi.fn<() => Promise<string>>());
vi.mock("server-only", () => ({}));
vi.mock("next-intl/server", () => ({ getLocale }));

const { languageHeader } = await import("./backend-language");

describe("languageHeader", () => {
  it("tells the backend the language of the page", async () => {
    getLocale.mockResolvedValue("pt-BR");
    await expect(languageHeader()).resolves.toEqual({ "accept-language": "pt-BR" });
  });
});
