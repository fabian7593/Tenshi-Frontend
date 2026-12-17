// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";

const mocks = vi.hoisted(() => ({ read: vi.fn() }));
vi.mock("../bell-actions", () => ({ markReadAction: mocks.read }));

import type { BellItemView } from "../bell-actions";
import { NotificationRow } from "./notification-row";

const item = (values: Partial<BellItemView> = {}): BellItemView => ({
  id: 5,
  notification_code: "SUBSCRIPTION_CANCELED",
  type: "BILLING",
  subject: "Your Pro plan ends on January 9",
  notification_message: "You keep it until then.",
  action_url: "/billing",
  action_text: "Resume the plan",
  is_read: false,
  created_date: new Date().toISOString(),
  ...values,
});

// The links stay on the page of the test: jsdom cannot navigate
document.addEventListener("click", (event) => {
  event.preventDefault();
});
beforeEach(() => {
  vi.clearAllMocks();
});

describe("NotificationRow", () => {
  it.each([
    "SUBSCRIPTION_ACTIVATED",
    "SUBSCRIPTION_CHANGED",
    "SUBSCRIPTION_CANCELED",
    "SUBSCRIPTION_RESUMED",
    "SUBSCRIPTION_ENDED",
    "PAYMENT_REFUNDED",
    "TRANSFER_APPROVED",
    "TRANSFER_REJECTED",
    "TRANSFER_TO_REVIEW",
    "SUBSCRIPTION_ENDS_SOON",
    "SUBSCRIPTION_RENEWS_SOON",
    "PAYMENT_NEEDS_ATTENTION",
    "CREDITS_EXHAUSTED",
    "CREDITS_EXPIRING",
  ])("%s has the icon of the billing and opens its page", (code) => {
    renderIntl(<NotificationRow item={item({ notification_code: code })} onRead={vi.fn()} />);
    expect(screen.getByTestId("notification-icon")).toHaveAttribute("data-type", "BILLING");
    expect(screen.getByRole("link", { name: /Resume the plan/ })).toHaveAttribute(
      "href",
      "/billing",
    );
  });

  it("a notice about a company opens that company first", () => {
    renderIntl(
      <NotificationRow
        item={item({
          notification_code: "CREDITS_EXHAUSTED",
          action_url: "/open?company=c1&to=/credits",
        })}
        onRead={vi.fn()}
      />,
    );
    expect(screen.getByRole("link")).toHaveAttribute("href", "/open?company=c1&to=/credits");
  });

  it("marks it read when it opens, once", async () => {
    const read = vi.fn();
    const { user, rerender } = renderIntl(<NotificationRow item={item()} onRead={read} />);
    await user.click(screen.getByRole("link"));
    expect(read).toHaveBeenCalledWith(5);
    expect(mocks.read).toHaveBeenCalledWith("5");
    rerender(<NotificationRow item={item({ is_read: true })} onRead={read} />);
    await user.click(screen.getByRole("link"));
    expect(read).toHaveBeenCalledOnce();
  });

  it("without a page of this web it only marks as read, and shows no button text", () => {
    renderIntl(
      <NotificationRow item={item({ action_url: "https://example.com" })} onRead={vi.fn()} />,
    );
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByRole("button")).not.toHaveTextContent("Resume the plan");
  });

  it("a type the web does not know shows the bell", () => {
    renderIntl(<NotificationRow item={item({ type: "ORDERS" })} onRead={vi.fn()} />);
    expect(screen.getByTestId("notification-icon").querySelector(".lucide-bell")).not.toBeNull();
  });
});
