import { describe, expect, it } from "vitest";
import { canGoBack, changeOf } from "./change";
import type { Holder } from "./mark";

const olga = (company: string | null, support = false): Holder => ({
  account: "7",
  company,
  support,
});
const names = { person: "olga@example.com", company: "Globex" };

describe("what changed since the page was drawn", () => {
  it("says which company the person works in now, and offers the way back", () => {
    expect(changeOf(olga("acme"), olga("globex"), names)).toEqual({
      kind: "company",
      company: "Globex",
      canGoBack: true,
    });
  });

  it("says that they entered a company as support, and lets them leave", () => {
    const entered = { kind: "support", company: "Globex", canGoBack: true };
    expect(changeOf(olga(null), olga("globex", true), names)).toEqual(entered);
    expect(changeOf(olga("acme"), olga("globex", true), names)).toEqual(entered);
  });

  it("never offers the way back into a support visit", () => {
    expect(changeOf(olga("acme", true), olga(null), { ...names, company: null })).toEqual({
      kind: "support_ended",
    });
    expect(changeOf(olga("acme", true), olga("globex", true), names)).toEqual({
      kind: "support",
      company: "Globex",
      canGoBack: false,
    });
  });

  it("says that another account is signed in, with no way back", () => {
    const marta: Holder = { account: "8", company: "acme", support: false };
    expect(changeOf(olga("acme"), marta, names)).toEqual({ kind: "account", person: names.person });
    expect(canGoBack(olga("acme"), marta)).toBe(false);
  });

  it("says that the person works in no company now", () => {
    expect(changeOf(olga("acme"), olga(null), { ...names, company: null })).toEqual({
      kind: "no_company",
    });
    expect(changeOf(olga(null), olga("globex"), names)).toMatchObject({ canGoBack: false });
  });
});
