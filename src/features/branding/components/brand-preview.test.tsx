// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIntl } from "../../../../test/render";
import { BRAND_BACKGROUNDS, brandTokens } from "@/lib/design/brand";
import { BrandPreview } from "./brand-preview";

const labels = {
  group: "Preview",
  menuItem: "Home",
  menuOther: "Reports",
  heading: "Welcome back",
  button: "Save",
  link: "See details",
  powered: "Powered by",
  poweredName: "Tenshi",
};

const base = { name: "Bella Bakery", logo: null, hidePoweredBy: false, labels };

describe("BrandPreview", () => {
  it("paints each theme with its own background and the accent of the company", () => {
    renderIntl(
      <>
        <BrandPreview {...base} theme="light" accent="#2563eb" />
        <BrandPreview {...base} theme="dark" accent="#2563eb" />
      </>,
    );
    const [light, dark] = screen.getAllByRole("group");
    expect(light?.getAttribute("style")).toContain("background: rgb(255, 255, 255)");
    expect(dark?.getAttribute("style")).toContain("background: rgb(23, 19, 31)");
    expect(BRAND_BACKGROUNDS).toEqual({ light: "#ffffff", dark: "#17131f" });
    const button = screen.getAllByText("Save")[0];
    expect(button?.getAttribute("style")).toContain("37, 99, 235");
    expect(brandTokens("#2563eb", "light").accent).toBe("#2563eb");
  });

  it("shows the name and the logo, and the line 'powered by' unless the company hides it", () => {
    const { rerender } = renderIntl(
      <BrandPreview {...base} theme="light" accent={null} logo="/brand/logo/a.png" />,
    );
    expect(screen.getByText("Bella Bakery")).toBeTruthy();
    expect(screen.getByText(/Powered by Tenshi/)).toBeTruthy();
    expect(document.querySelector("img")?.getAttribute("src")).toBe("/brand/logo/a.png");
    rerender(<BrandPreview {...base} theme="light" accent={null} hidePoweredBy />);
    expect(screen.queryByText(/Powered by/)).toBeNull();
  });

  it("falls back to the colors of the app when the color is not a valid one", () => {
    renderIntl(<BrandPreview {...base} theme="dark" accent="nope" />);
    expect(screen.getByText("Save").getAttribute("style")).toContain("var(--accent)");
  });
});
