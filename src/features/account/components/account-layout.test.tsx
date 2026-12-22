// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "../messages/en.json";
import { AccountLayout } from "./account-layout";

const mocks = vi.hoisted(() => ({ context: {}, providers: [] as string[] }));
vi.mock("next/navigation", () => ({ usePathname: () => "/account/companies" }));
// The tabs that features declare in the menu are tested in src/features/home
vi.mock("@/features/home", () => ({ moreTabs: () => Promise.resolve([]) }));
vi.mock("@/features/auth/server", () => ({
  requireContext: () => Promise.resolve({ session: {}, context: mocks.context }),
  loadFeatures: () => Promise.resolve({ SESSIONS_PAGE: false, PRIVACY_PAGE: false }),
  loadOAuthProviders: () => Promise.resolve(mocks.providers),
}));
vi.mock("next-intl/server", () => ({
  getTranslations: (namespace: string) => {
    const scope = namespace.split(".").reduce<unknown>((node, key) => (node as never)[key], {
      account: en.account,
      shell: { breadcrumb: "Breadcrumb", areas: { account: "Account" }, backTo: "Back" },
    });
    const messages = scope as Record<string, string>;
    return Promise.resolve((key: string, values?: { count?: number }) => {
      const text = key.split(".").reduce<unknown>((node, part) => (node as never)[part], messages);
      const raw = typeof text === "string" ? text : key;
      // The plural of the tab name: the test needs only the one/other branch
      const plural = /^(.*)\{count, plural, one \{([^}]*)\} other \{([^}]*)\}\}(.*)$/.exec(raw);
      if (plural === null) return raw;
      const branch = values?.count === 1 ? plural[2] : plural[3];
      return `${plural[1]}${branch}${plural[4]}`.replace("#", String(values?.count));
    });
  },
}));

async function show() {
  const element = await AccountLayout({ children: <p>content</p> });
  render(
    <NextIntlClientProvider locale="en" messages={{ account: en.account }}>
      {element}
    </NextIntlClientProvider>,
  );
}

describe("AccountLayout, the Connected accounts tab", () => {
  beforeEach(() => {
    mocks.context = { tenancy: "single", pendingInvitations: 0, modules: new Set(["oauth"]) };
  });

  it("is there when the app offers a way of signing in to link", async () => {
    mocks.providers = ["google"];
    await show();
    expect(screen.getByRole("link", { name: "Connected accounts" })).toBeInTheDocument();
  });

  it("is not there when the app offers none, like the menu and the search", async () => {
    mocks.providers = [];
    await show();
    expect(screen.queryByRole("link", { name: "Connected accounts" })).toBeNull();
  });
});

describe("AccountLayout, the Companies tab", () => {
  beforeEach(() => {
    mocks.context = { tenancy: "multi", pendingInvitations: 0, modules: new Set<string>() };
  });

  it("is there for a multi-tenant app, without a number when nothing waits", async () => {
    await show();
    expect(screen.getByRole("link", { name: "Companies" })).toBeInTheDocument();
    expect(screen.queryByTestId("tab-badge")).toBeNull();
  });

  it("carries the number of pending invitations with a name a screen reader can read", async () => {
    mocks.context = { ...mocks.context, pendingInvitations: 1 };
    await show();
    const tab = screen.getByRole("link", { name: "Companies (1 pending invitation)" });
    expect(tab).toBeInTheDocument();
    expect(screen.getByTestId("tab-badge")).toHaveTextContent("1");
  });

  it("is not there in a single-tenant app", async () => {
    mocks.context = { ...mocks.context, tenancy: "single", pendingInvitations: 3 };
    await show();
    expect(screen.queryByRole("link", { name: /Companies/ })).toBeNull();
  });
});
