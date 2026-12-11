// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIntl } from "../../../../test/render";
import { Button } from "@/components/ui";
import { CheckoutLink } from "./checkout-link";

describe("the way to the checkout", () => {
  it("is a plain link, so the browser loads a whole page with the policy of the checkout", () => {
    renderIntl(
      <Button asChild variant="primary">
        <CheckoutLink
          request={{ kind: "buy", planCode: "pro", priceId: 2, seats: 5 }}
          data-testid="buy"
        >
          Buy
        </CheckoutLink>
      </Button>,
    );
    const link = screen.getByRole("link", { name: "Buy" });
    expect(link).toHaveAttribute("href", "/billing/checkout?kind=buy&plan=pro&price=2&seats=5");
    expect(link).toHaveAttribute("data-testid", "buy");
    expect(link.className).not.toBe("");
  });

  it("is one: no other file writes its address", () => {
    // Comments may name it (lines that begin with an asterisk)
    const writes = /^(?!\s*\*).*(["'`]\/billing\/checkout|checkoutHref\()/m;
    const files = readdirSync("src", { recursive: true, encoding: "utf8" })
      .map((file) => file.replaceAll("\\", "/"))
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
      .filter((file) => writes.test(readFileSync(`src/${file}`, "utf8")))
      .sort();
    expect(files).toEqual([
      // Builds the address
      "features/billing/checkout-rules.ts",
      // The link everybody uses
      "features/billing/components/checkout-link.tsx",
      // The addresses with the policy of the providers
      "lib/security/provider-sources.ts",
    ]);
  });
});
