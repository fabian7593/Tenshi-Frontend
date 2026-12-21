// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/messages/en.json";

const saas = vi.hoisted(() => ({ companies: true }));
vi.mock("@/features/auth/server", () => ({ loadSaas: () => Promise.resolve(saas) }));
vi.mock("next-intl/server", () => ({
  getTranslations: () =>
    Promise.resolve((key: string) =>
      key.split(".").reduce<unknown>((node, part) => (node as never)[part], en),
    ),
}));

const { default: FileOfAnotherCompany } = await import("./page");

describe("a file of another company or account", () => {
  beforeEach(() => {
    saas.companies = true;
  });

  it("with companies, says the person changed company or account", async () => {
    render(await FileOfAnotherCompany());
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(en.errors.changedTitle);
  });

  it("without companies, never names a company", async () => {
    saas.companies = false;
    render(await FileOfAnotherCompany());
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      en.errors.changedAccountTitle,
    );
    expect(document.body).not.toHaveTextContent(/compan/i);
  });
});
