import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("what a search engine may show", () => {
  it("is this list: any other page stays out until somebody adds it here on purpose", () => {
    const pages = readdirSync("src", { recursive: true, encoding: "utf8" })
      .map((file) => file.replaceAll("\\", "/"))
      .filter((file) => /\.tsx$/.test(file) && !file.endsWith(".test.tsx"))
      .filter((file) =>
        /publicPage\(|legalMetadata\("|landingPageMetadata\(/.test(
          readFileSync(`src/${file}`, "utf8"),
        ),
      )
      .sort();
    expect(pages).toEqual([
      "app/(public)/register/page.tsx",
      "app/(public)/sign-in/page.tsx",
      "app/(site)/pricing/page.tsx",
      "app/(site)/privacy/page.tsx",
      "app/(site)/terms/page.tsx",
      // The landing, when the project has one with its own words (its samples are never listed)
      "app/page.tsx",
      // The title and the description of the two legal pages
      "features/legal/pages.tsx",
    ]);
  });
});
