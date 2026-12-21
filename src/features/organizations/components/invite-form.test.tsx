// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { inviteAction } from "../actions/invitations";
import type { InvitationDelivery } from "../invitations-rules";
import { DeliveryNotice } from "./delivery-notice";
import { InviteForm } from "./invite-form";

vi.mock("../actions/invitations", () => ({ inviteAction: vi.fn() }));
vi.mock("./support-mode", () => ({ useSupportBlock: () => null }));

const delivery = (emailSent: boolean): InvitationDelivery => ({
  invitation: {
    id: "1",
    email: "ana@example.com",
    roleCode: "member",
    status: "pending",
    expiresAt: "2030-01-01T00:00:00Z",
    invitedBy: null,
    invitedByName: null,
    createdDate: "2029-01-01T00:00:00Z",
    canResend: true,
  },
  acceptUrl: "https://app.example.com/invitation/abc",
  emailSent,
});

describe("the invitation form", () => {
  const roles = [{ code: "member", name: "Member", level: 10, assignable: true }];

  it("offers by email (the default) or a link, and the button follows the choice", async () => {
    const { user } = renderIntl(
      <InviteForm title="Invite someone" companyName="Acme Inc." roles={roles} />,
    );
    expect(screen.getByRole("radio", { name: /By email/ })).toBeChecked();
    expect(screen.getByRole("button", { name: "Send invitation" })).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: /Copy a link/ }));
    expect(screen.getByRole("button", { name: "Create link" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send invitation" })).toBeNull();
    expect(document.querySelector('input[name="delivery"]')).toHaveValue("link");
  });

  it("keeps what happened with the invitation that took the last seat, and only that", async () => {
    vi.mocked(inviteAction).mockResolvedValue({ delivery: delivery(false) });
    const view = renderIntl(
      <InviteForm title="Invite someone" companyName="Acme Inc." roles={roles} />,
    );
    await view.user.type(screen.getByRole("textbox"), "ana@example.com");
    await view.user.click(screen.getByRole("button", { name: "Send invitation" }));
    expect(
      await screen.findByText("The link for ana@example.com to join Acme Inc. is ready."),
    ).toBeInTheDocument();
    view.rerender(
      <InviteForm title="Invite someone" companyName="Acme Inc." roles={roles} waiting />,
    );
    expect(screen.getByRole("button", { name: "Copy link" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Send invitation" })).toBeNull();
  });

  it("is not drawn while there is no seat to invite with", () => {
    renderIntl(<InviteForm title="Invite someone" companyName="Acme Inc." roles={roles} waiting />);
    expect(screen.queryByText("Invite someone")).toBeNull();
  });

  it("speaks Spanish", () => {
    renderIntl(<InviteForm title="Invitar" companyName="Acme Inc." roles={roles} />, {
      locale: "es",
    });
    expect(screen.getByRole("radio", { name: /Por correo/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /Copiar un enlace/ })).toBeInTheDocument();
  });
});

describe("what an invitation answers", () => {
  it("shows a link made to share big, with the one-time note", () => {
    renderIntl(<DeliveryNotice delivery={delivery(false)} companyName="Acme Inc." />);
    expect(
      screen.getByText("The link for ana@example.com to join Acme Inc. is ready."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy link" })).toBeVisible();
    expect(screen.getByText(/shown only now/)).toBeVisible();
    expect(screen.queryByText("Prefer to copy the link?")).toBeNull();
  });

  it("says the email went out and keeps the link in a detail", () => {
    renderIntl(<DeliveryNotice delivery={delivery(true)} companyName="Acme Inc." />);
    expect(
      screen.getByText("Invitation to Acme Inc. sent to ana@example.com."),
    ).toBeInTheDocument();
    expect(screen.getByText("Prefer to copy the link?")).toBeInTheDocument();
  });
});
