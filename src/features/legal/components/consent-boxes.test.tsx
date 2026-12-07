// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import legal from "../messages/en.json";
import type { LegalKind, LegalLink } from "../links";
import { ConsentBoxes } from "./consent-boxes";

const links: Record<LegalKind, LegalLink> = {
  terms: { href: "/terms", external: false },
  privacy: { href: "https://example.com/privacy", external: true },
};

function show(props: Partial<Parameters<typeof ConsentBoxes>[0]> = {}) {
  const onChange = vi.fn();
  render(
    <NextIntlClientProvider locale="en" messages={legal}>
      <ConsentBoxes
        consents={[{ type: "terms" }, { type: "privacy" }, { type: "marketing" }]}
        links={links}
        value={{}}
        onChange={onChange}
        {...props}
      />
    </NextIntlClientProvider>,
  );
  return onChange;
}

describe("the consent boxes", () => {
  it("draws one box per required text, each linked to its page", () => {
    show();
    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
    expect(screen.getByRole("link", { name: "terms of service" })).toHaveAttribute(
      "href",
      "/terms",
    );
    const privacy = screen.getByRole("link", { name: "privacy policy" });
    expect(privacy).toHaveAttribute("href", "https://example.com/privacy");
    // A page of another site opens in a new tab, safely
    expect(privacy).toHaveAttribute("target", "_blank");
    expect(privacy.getAttribute("rel")).toContain("noreferrer");
    // A type with no page of its own is written generically
    expect(screen.getByText("I accept: marketing.")).toBeInTheDocument();
  });

  it("names each box with its type, so the server action reads what was ticked", () => {
    show();
    const names = screen.getAllByRole("checkbox").map((box) => box.getAttribute("name"));
    expect(names).toEqual(["consent_terms", "consent_privacy", "consent_marketing"]);
  });

  it("reports what the person ticks, and marks only the missing ones after a try", () => {
    const onChange = show({ value: { terms: true }, showErrors: true });
    fireEvent.click(screen.getAllByRole("checkbox")[1] as HTMLElement);
    expect(onChange).toHaveBeenCalledWith("privacy", true);
    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(screen.getAllByRole("checkbox")[0]).not.toHaveAttribute("aria-invalid");
    expect(screen.getAllByRole("checkbox")[1]).toHaveAttribute("aria-invalid", "true");
  });

  it("shows no mistake before the person tried", () => {
    show();
    expect(screen.queryAllByRole("alert")).toHaveLength(0);
  });
});
