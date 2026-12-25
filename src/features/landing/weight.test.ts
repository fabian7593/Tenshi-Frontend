import { describe, expect, it } from "vitest";

const files = import.meta.glob<string>("./**/*.{ts,tsx}", {
  eager: true,
  query: "?raw",
  import: "default",
});

/**
 * The browser downloads every client component that is behind the doors a page comes in through, used or not. These ones
 * lead to the whole app (the editor of the plans, the chat, the table of the companies): the first visitor would wait for them.
 */
const WHOLE_APP: Record<string, string> = {
  "@/features/auth": "@/features/auth/server",
  "@/features/billing": "@/features/billing/server",
  "@/features/legal": "@/features/legal/server",
  "@/components/shell": "the file of the component, like @/components/shell/logo",
};

describe("the weight of the landing", () => {
  it.each(Object.entries(WHOLE_APP))("never comes in through %s: use %s", (door) => {
    const guilty = Object.entries(files)
      .filter(([path, text]) => !path.includes(".test.") && text.includes(`from "${door}"`))
      .map(([path]) => path);
    expect(guilty).toEqual([]);
  });
});
