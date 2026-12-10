// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { AUTO_CHECK_MS, AUTO_CHECKS, type DomainState, type DomainView } from "../domain-rules";
import en from "../messages/en.json";
import es from "../messages/es.json";
import ja from "../messages/ja.json";
import pt from "../messages/pt-BR.json";
import zh from "../messages/zh-CN.json";
import { DomainCard } from "./domain-card";

const records = [
  { type: "CNAME" as const, name: "app.acme.com", value: "app.example.com" },
  { type: "TXT" as const, name: "_tenshi-verify.app.acme.com", value: "tenshi-verify=abc" },
];
const view = (over: Partial<DomainView> = {}): DomainView => ({
  included: true,
  domain: "app.acme.com",
  status: "pending",
  applied: false,
  records,
  verifiedAt: null,
  ...over,
});
const none = view({ domain: null, status: null, records: [] });
const on = view({ status: "verified", applied: true, verifiedAt: "2026-12-10T12:00:00.000Z" });
const found = (txt: string, cname: string, values: string[] = []): DomainState => ({
  ok: true,
  check: {
    verified: txt === "ok",
    txt: { result: txt as "ok", found: [] },
    cname: { result: cname as "ok", found: values },
  },
});

const actions = {
  save: vi.fn<(previous: DomainState, data: FormData) => Promise<DomainState>>(),
  verify: vi.fn<() => Promise<DomainState>>(),
  remove: vi.fn<() => Promise<DomainState>>(),
};
const card = (over: Partial<Parameters<typeof DomainCard>[0]> = {}) => (
  <DomainCard
    view={view()}
    path="/o/acme/sign-in"
    canEdit
    plansHref="/billing/plans"
    actions={actions}
    {...over}
  />
);

/** Presses a button again once it is free: while its action runs, a second click does nothing. */
const pressAgain = (button: () => HTMLElement, action: { mock: { calls: unknown[] } }) => {
  const before = action.mock.calls.length;
  return waitFor(() => {
    fireEvent.click(button());
    expect(action.mock.calls.length).toBe(before + 1);
  });
};

let hidden = false;
beforeEach(() => {
  hidden = false;
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  actions.save.mockResolvedValue({ ok: true });
  actions.verify.mockResolvedValue(found("missing", "missing"));
  actions.remove.mockResolvedValue({ ok: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("DomainCard", () => {
  it("starts with one field, and sends what the person wrote", async () => {
    renderIntl(card({ view: none }));
    expect(screen.getByRole("listitem", { current: "step" }).textContent).toContain("Your domain");
    expect(screen.queryByTestId("domain-records")).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove the domain" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Write your domain"), {
      target: { value: "app.acme.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => {
      expect(actions.save).toHaveBeenCalledTimes(1);
    });
    expect(actions.save.mock.calls[0]?.[1].get("domain")).toBe("app.acme.com");
  });

  it("explains a root domain in words, under the field", async () => {
    actions.save.mockResolvedValue({
      view: {
        kind: "refused",
        issues: [{ field: "domain", code: "invalid", params: { reason: "root_domain" } }],
      },
    });
    renderIntl(card({ view: none }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText(/Use a subdomain, like app.yourcompany.com/)).toBeTruthy();
    expect(screen.getByLabelText("Write your domain").getAttribute("aria-invalid")).toBe("true");
  });

  it("shows the record that proves a domain another company only wrote", async () => {
    actions.save.mockResolvedValue({
      view: { kind: "refused", reason: "domain_taken" },
      proof: records.slice(1),
    });
    renderIntl(card({ view: none }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText(/has not proved it/)).toBeTruthy();
    expect(screen.getByText("tenshi-verify=abc")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save again" })).toBeTruthy();
  });

  it("gives the two records with a button that copies each name and value", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    renderIntl(card());
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const table = screen.getByTestId("domain-records");
    expect(within(table).getAllByRole("button")).toHaveLength(4);
    fireEvent.click(screen.getByRole("button", { name: "Copy the value of the TXT record" }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith("tenshi-verify=abc");
    });
    expect(screen.getByText(/"app" and "_tenshi-verify.app"/)).toBeTruthy();
    expect(actions.verify).not.toHaveBeenCalled();
  });

  it("checks when the person says the records are there, and says what it found in each one", async () => {
    actions.verify.mockResolvedValue(found("missing", "different", ["old.host.net", "x.net"]));
    renderIntl(card());
    fireEvent.click(screen.getByRole("button", { name: "I created them" }));
    expect((await screen.findByTestId("domain-result-TXT")).textContent).toBe("TXT Not there yet");
    expect(screen.getByTestId("domain-result-CNAME").textContent).toBe(
      "CNAME It has another value: old.host.net and x.net",
    );
    actions.verify.mockResolvedValue(found("unavailable", "ok"));
    await pressAgain(() => screen.getByRole("button", { name: "Check" }), actions.verify);
    expect(await screen.findByText(/The DNS did not answer/)).toBeTruthy();
    expect(screen.getByTestId("domain-result-CNAME").textContent).toBe("CNAME Ready");
    // The records are one click away
    fireEvent.click(screen.getByRole("button", { name: "See the records" }));
    expect(screen.getByTestId("domain-records")).toBeTruthy();
  });

  it("repeats the check by itself for a few minutes, and not while the tab is hidden", async () => {
    vi.useFakeTimers();
    renderIntl(card());
    const pass = (times: number) => act(() => vi.advanceTimersByTimeAsync(AUTO_CHECK_MS * times));
    await pass(2);
    expect(actions.verify).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "I created them" }));
    await pass(1);
    expect(actions.verify).toHaveBeenCalledTimes(2);
    hidden = true;
    await pass(5);
    expect(actions.verify).toHaveBeenCalledTimes(2);
    hidden = false;
    await pass(AUTO_CHECKS + 5);
    expect(actions.verify).toHaveBeenCalledTimes(1 + AUTO_CHECKS);
  });

  it("says that the app opens there, with the link, and warns when the visits do not arrive", async () => {
    actions.verify.mockResolvedValue(found("ok", "missing"));
    const { rerender } = renderIntl(card());
    fireEvent.click(screen.getByRole("button", { name: "I created them" }));
    await screen.findByTestId("domain-result-TXT");
    rerender(card({ view: on }));
    expect(screen.getByRole("link", { name: "app.acme.com" }).getAttribute("href")).toBe(
      "https://app.acme.com",
    );
    expect(screen.getByTestId("domain-on").textContent).toContain("since December 10, 2026");
    expect(screen.getByText(/we do not see its CNAME record yet/)).toBeTruthy();
    expect(screen.queryByTestId("domain-records")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "See the records" }));
    expect(screen.getByText(/Do not delete these records/)).toBeTruthy();
  });

  it("says which record is missing when the domain stopped working, and checks again", async () => {
    renderIntl(card({ view: view({ status: "failed" }) }));
    expect(screen.getByRole("alert").textContent).toContain("stopped opening at app.acme.com");
    expect(screen.getByRole("alert").textContent).toContain("TXT record");
    expect(screen.getByTestId("domain-records")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    expect(await screen.findByTestId("domain-result-TXT")).toBeTruthy();
  });

  it("offers the plan without the feature, and keeps a domain that was saved", () => {
    const { rerender } = renderIntl(card({ view: { ...none, included: false } }));
    expect(screen.getByRole("link", { name: "Change plan" }).getAttribute("href")).toBe(
      "/billing/plans",
    );
    expect(screen.queryByRole("textbox")).toBeNull();
    rerender(card({ view: view({ included: false }) }));
    expect(screen.getByText(/We keep app.acme.com/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Remove the domain" })).toBeTruthy();
    rerender(card({ view: { ...none, included: false }, plansHref: null }));
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("asks before removing, and says where the people will sign in", async () => {
    renderIntl(card({ view: on }));
    fireEvent.click(screen.getByRole("button", { name: "Remove the domain" }));
    const dialog = screen.getByRole("dialog", { name: "Remove app.acme.com?" });
    expect(dialog.textContent).toContain("/o/acme/sign-in");
    expect(actions.remove).not.toHaveBeenCalled();
    actions.remove.mockResolvedValueOnce({ view: { kind: "unavailable" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    expect(await within(dialog).findByRole("alert")).toBeTruthy();
    await pressAgain(() => within(dialog).getByRole("button", { name: "Remove" }), actions.remove);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("only tells the state to a person who may not change it", () => {
    const { rerender } = renderIntl(card({ view: on, canEdit: false }));
    expect(screen.getByText("The app opens at app.acme.com.")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    rerender(card({ view: none, canEdit: false }));
    expect(screen.getByText("There is no domain connected.")).toBeTruthy();
  });
});

describe("the texts of the domain", () => {
  it("never speak of certificates nor of the server that makes them, in any language", () => {
    for (const messages of [en, es, pt, zh, ja])
      expect(JSON.stringify(messages.branding.domain)).not.toMatch(
        /caddy|\bssl\b|\btls\b|https|certific|证书|証明書/i,
      );
  });
});
