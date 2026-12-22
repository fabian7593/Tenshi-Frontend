// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { DestinationView, WebhooksView } from "../rules";

/** Phase 4, the webhooks screen: empty with examples, the three steps of a new destination, states, plan. */

const { create, update, remove, rotate, test, delivery, deliveries, again, refresh } = vi.hoisted(
  () => ({
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    rotate: vi.fn(),
    test: vi.fn(),
    delivery: vi.fn(),
    deliveries: vi.fn(),
    again: vi.fn(),
    refresh: vi.fn(),
  }),
);
vi.mock("../actions/webhooks", () => ({
  createDestinationAction: create,
  updateDestinationAction: update,
  deleteDestinationAction: remove,
  rotateSecretAction: rotate,
  sendTestAction: test,
  deliveryAction: delivery,
  deliveriesAction: deliveries,
  sendAgainAction: again,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, replace: vi.fn(), push: vi.fn() }),
}));

import { WebhooksBoard } from "./webhooks-board";

const destination = (over: Partial<DestinationView> = {}): DestinationView => ({
  id: 7,
  url: "https://hooks.zapier.com/hooks/catch/1/abc",
  description: "Sales sheet",
  events: ["payment.succeeded"],
  active: true,
  state: "working",
  failures: 0,
  failingSince: null,
  last: { arrived: true },
  createdAt: "2026-12-01T10:00:00.000Z",
  ...over,
});
const view = (over: Partial<WebhooksView> = {}): WebhooksView => ({
  space: "organization",
  state: "on",
  limits: { max: 10, used: 0, pauseAfter: 20, maxAttempts: 6 },
  groups: [
    { key: "payments", name: "Payments" },
    { key: "team", name: "Team" },
  ],
  events: [
    {
      name: "payment.succeeded",
      group: "payments",
      title: "A payment was approved",
      description: "Money arrived.",
      example: "{}",
    },
    {
      name: "organization.member_added",
      group: "team",
      title: "Someone joined the team",
      description: "A person became a member.",
      example: "{}",
    },
  ],
  destinations: [],
  ...over,
});
const sentTest = {
  id: 40,
  event: "webhook.ping",
  status: "pending",
  reason: null,
  attempts: 0,
  responseCode: null,
  durationMs: null,
  eventId: "evt_1",
  payload: "{}",
  responseBody: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  deliveredAt: null,
};

afterEach(() => {
  vi.clearAllMocks();
});

describe("the webhooks screen", () => {
  it("empty, it says what it is for, with three examples and one button", () => {
    renderIntl(<WebhooksBoard view={view()} platform={false} billing />);
    expect(screen.getByText("Connect this app to your other tools")).toBeInTheDocument();
    expect(within(screen.getByTestId("webhook-examples")).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getAllByRole("button", { name: "Add a destination" })).toHaveLength(1);
    // A company only hears of its own payments: its example is not "when a payment arrives"
    expect(screen.getByText(/when a visitor leaves you a message/)).toBeInTheDocument();
  });

  it("adds a destination in three steps: where, what, test; the secret is shown once", async () => {
    create.mockResolvedValue({
      ok: true,
      value: { destination: destination(), secret: "whsec_abc" },
    });
    test.mockResolvedValue({ ok: true, value: sentTest });
    delivery.mockResolvedValue({
      ok: true,
      value: { ...sentTest, status: "failed", reason: "answered_error", attempts: 1 },
    });
    const { user } = renderIntl(<WebhooksBoard view={view()} platform={false} billing />);
    await user.click(screen.getByTestId("webhook-add"));
    const dialog = screen.getByRole("dialog");
    // Where: the address is checked before going on
    await user.click(within(dialog).getByTestId("webhook-next"));
    expect(within(dialog).getByText("Paste the address the other tool gives you.")).toBeVisible();
    await user.type(within(dialog).getByTestId("webhook-url"), "https://hooks.zapier.com/x");
    await user.type(within(dialog).getByTestId("webhook-name"), "Sales sheet");
    await user.click(within(dialog).getByTestId("webhook-next"));
    // What: every event by default; choosing some shows the catalog with its descriptions
    await user.click(within(dialog).getByTestId("webhook-events-all"));
    expect(within(dialog).getByText("Money arrived.")).toBeVisible();
    await user.click(within(dialog).getByTestId("webhook-event-payment.succeeded"));
    await user.click(within(dialog).getByTestId("webhook-save"));
    expect(create).toHaveBeenCalledWith(false, {
      url: "https://hooks.zapier.com/x",
      events: ["payment.succeeded"],
      description: "Sales sheet",
    });
    // Test: the secret once, then the result in words
    expect(await within(dialog).findByDisplayValue("whsec_abc")).toBeVisible();
    await user.click(within(dialog).getByTestId("webhook-send-test"));
    await waitFor(
      () => {
        expect(within(dialog).getByTestId("webhook-test-result")).toHaveTextContent(
          "The test did not arrive",
        );
      },
      { timeout: 4000 },
    );
    expect(test).toHaveBeenCalledWith(false, 7);
  });

  it("a private address the backend refuses says why, next to the address, and goes back to it", async () => {
    create.mockResolvedValue({
      ok: false,
      view: { kind: "refused", reason: "invalid_url", facts: { problem: "private" } },
    });
    const { user } = renderIntl(<WebhooksBoard view={view()} platform={false} billing />);
    await user.click(screen.getByTestId("webhook-add"));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByTestId("webhook-url"), "http://192.168.1.20/hook");
    await user.click(within(dialog).getByTestId("webhook-next"));
    await user.click(within(dialog).getByTestId("webhook-save"));
    expect(
      await within(dialog).findByText(/That address is private: it only opens inside one network/),
    ).toBeVisible();
    expect(within(dialog).getByTestId("webhook-url")).toBeVisible();
  });

  it("never says that a destination works when nothing arrived there: it offers a test", async () => {
    test.mockResolvedValue({ ok: true, value: { ...sentTest, status: "succeeded" } });
    const { user } = renderIntl(
      <WebhooksBoard
        view={view({
          destinations: [
            destination(),
            destination({ id: 8, last: null }),
            destination({ id: 9, last: { arrived: false } }),
          ],
        })}
        platform={false}
        billing
      />,
    );
    const states = screen.getAllByTestId("webhook-state").map((badge) => badge.textContent);
    expect(states).toEqual(["Working", "Not tested", "The last one did not arrive"]);
    // The one that works keeps its test in the menu; the other two show it on the card
    const buttons = screen.getAllByRole("button", { name: "Send a test" });
    expect(buttons).toHaveLength(2);
    await user.click(buttons[1] as HTMLElement);
    expect(await screen.findByRole("dialog")).toBeVisible();
  });

  it("a test says what the other tool answered, what to do and what happens next, and stays until it is read", async () => {
    const failed = {
      ...sentTest,
      status: "failed",
      reason: "answered_error",
      attempts: 1,
      responseCode: 500,
      responseBody: "boom",
    };
    test.mockResolvedValue({ ok: true, value: failed });
    const { user } = renderIntl(
      <WebhooksBoard view={view({ destinations: [destination()] })} platform={false} billing />,
    );
    await user.click(screen.getByTestId("webhook-destination-7-more"));
    await user.click(await screen.findByRole("menuitem", { name: "Send a test" }));
    const dialog = await screen.findByRole("dialog", { name: "Test of “Sales sheet”" });
    const result = (await within(dialog).findByText("The test did not arrive")).parentElement;
    // Whose problem it is, and what a real notice would do
    expect(result).toHaveTextContent("hooks.zapier.com");
    expect(result).toHaveTextContent("The problem is there, not here.");
    expect(result).toHaveTextContent("is tried up to 6 times");
    // The address is right: it does not offer to change it. The answer is folded
    expect(within(dialog).queryByRole("button", { name: "Change the address" })).toBeNull();
    expect(within(dialog).getByText("boom")).not.toBeVisible();

    // Fixed there, sent again from the same place
    test.mockResolvedValue({ ok: true, value: { ...failed, status: "succeeded", reason: null } });
    await user.click(within(dialog).getByRole("button", { name: "Send another test" }));
    await waitFor(() => {
      expect(within(dialog).getByTestId("webhook-test-result")).toHaveTextContent(
        "The test arrived",
      );
    });
    expect(test).toHaveBeenCalledTimes(2);
  });

  it("when the address is wrong, the test leads to change it", async () => {
    test.mockResolvedValue({
      ok: true,
      value: { ...sentTest, status: "failed", reason: "answered_error", responseCode: 404 },
    });
    const { user } = renderIntl(
      <WebhooksBoard view={view({ destinations: [destination()] })} platform={false} billing />,
    );
    await user.click(screen.getByTestId("webhook-destination-7-more"));
    await user.click(await screen.findByRole("menuitem", { name: "Send a test" }));
    await user.click(await screen.findByRole("button", { name: "Change the address" }));
    expect(screen.getByTestId("webhook-url")).toHaveValue(destination().url);
  });

  it("says the state of each destination in words, and why one paused by itself", () => {
    renderIntl(
      <WebhooksBoard
        view={view({
          limits: { max: 10, used: 2, pauseAfter: 20, maxAttempts: 6 },
          destinations: [
            destination(),
            destination({
              id: 8,
              description: null,
              active: false,
              state: "paused_by_itself",
              failures: 20,
              failingSince: "2026-12-02T10:00:00.000Z",
            }),
          ],
        })}
        platform={false}
        billing
      />,
    );
    expect(
      within(screen.getByTestId("webhook-destination-7")).getByTestId("webhook-state"),
    ).toHaveTextContent("Working");
    const paused = screen.getByTestId("webhook-destination-8");
    expect(within(paused).getByRole("heading", { name: "hooks.zapier.com" })).toBeVisible();
    expect(within(paused).getByTestId("webhook-state")).toHaveTextContent("Paused by itself");
    expect(within(paused).getByText(/after 20 deliveries in a row did not arrive/)).toBeVisible();
    expect(screen.getByTestId("webhook-limit")).toHaveTextContent("2 of 10 destinations");
  });

  it("without webhooks in the plan, it offers “Change plan” and still lists what exists", () => {
    renderIntl(
      <WebhooksBoard
        view={view({ state: "not_in_plan", destinations: [destination()] })}
        platform={false}
        billing
      />,
    );
    expect(screen.getByText("Webhooks are not in your plan")).toBeVisible();
    expect(screen.getByRole("link", { name: "Change plan" })).toHaveAttribute(
      "href",
      "/billing/plans",
    );
    expect(screen.queryByTestId("webhook-add")).toBeNull();
    expect(screen.getByTestId("webhook-destination-7")).toBeVisible();
  });

  it("asks before deleting, and pauses with the switch", async () => {
    remove.mockResolvedValue({ ok: true, value: null });
    update.mockResolvedValue({ ok: true, value: destination({ active: false, state: "paused" }) });
    const { user } = renderIntl(
      <WebhooksBoard view={view({ destinations: [destination()] })} platform billing={false} />,
    );
    await user.click(screen.getByRole("switch", { name: "Send to “Sales sheet”" }));
    await waitFor(() => {
      expect(update).toHaveBeenCalledWith(true, 7, { is_active: false });
    });
    await user.click(screen.getByTestId("webhook-destination-7-more"));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    const confirm = await screen.findByRole("dialog");
    expect(confirm).toHaveTextContent("This cannot be undone.");
    await user.click(within(confirm).getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(remove).toHaveBeenCalledWith(true, 7);
    });
  });
});
