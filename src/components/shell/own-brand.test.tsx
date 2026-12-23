// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defaultConfig, validateFrontendConfig } from "@/lib/frontend-config/schema";
import { taglineOf } from "@/lib/frontend-config/tagline";
import type * as ConfigNamespace from "../../../tenshi-web.config";
import { Logo } from "./logo";

type ConfigModule = typeof ConfigNamespace;
const brand = vi.hoisted(() => ({ logo: null as string | null }));
vi.mock("../../../tenshi-web.config", async (original) => {
  const real = await original<ConfigModule>();
  const publicConfig = Object.defineProperty({ ...real.publicConfig }, "logo", {
    get: () => brand.logo,
  });
  return { ...real, publicConfig };
});

describe("a project with its own name and logo", () => {
  afterEach(() => {
    brand.logo = null;
    vi.unstubAllEnvs();
  });

  it("shows BRAND.LOGO wherever the logo of the app is, and the logo of the company before it", () => {
    brand.logo = "/acme.svg";
    const app = render(<Logo brand="ACME" />);
    expect(app.container.querySelector("img")?.getAttribute("src")).toBe("/acme.svg");
    const company = render(<Logo brand="BAKERY" image="/brand/logo/bakery" />);
    expect(company.container.querySelector("img")?.getAttribute("src")).toBe("/brand/logo/bakery");
  });

  it("without BRAND.LOGO it is the diamond", () => {
    const { container } = render(<Logo brand="TENSHI" />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
  });

  it("only Tenshi itself speaks about the framework", async () => {
    const load = () => vi.importActual<ConfigModule>("../../../tenshi-web.config");
    expect((await load()).publicConfig).toMatchObject({ isTenshi: true, logo: null });
    vi.resetModules();
    vi.stubEnv(
      "TENSHI_FRONTEND_CONFIG",
      JSON.stringify({ BRAND: { NAME: "Acme", LOGO: "/acme.svg" } }),
    );
    expect((await load()).publicConfig).toMatchObject({ isTenshi: false, logo: "/acme.svg" });
  });

  it("BRAND.TAGLINE is one text, or one per language with the default language as the fallback", () => {
    const parse = (TAGLINE: unknown) => {
      const result = validateFrontendConfig({ BRAND: { TAGLINE } });
      if (!result.ok) throw new Error(JSON.stringify(result.issues));
      return result.config;
    };
    expect(taglineOf(defaultConfig(), "en")).toBeNull();
    expect(taglineOf(parse("Book in a minute"), "es")).toBe("Book in a minute");
    const both = parse({ en: "Book in a minute", es: "Reserva en un minuto" });
    expect(taglineOf(both, "es")).toBe("Reserva en un minuto");
    expect(taglineOf(both, "ja")).toBe("Book in a minute");
    expect(validateFrontendConfig({ BRAND: { TAGLINE: { fr: "x" } } }).ok).toBe(false);
  });
});
