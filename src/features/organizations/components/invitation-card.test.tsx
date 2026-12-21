// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { LinkInvitation } from "../link-invitation-rules";
import { InvitationCard } from "./invitation-card";

const open: LinkInvitation = {
  kind: "found",
  id: "12",
  company: "Café Norte",
  agency: "Agencia Horizonte",
  role: "Member",
  emailHint: "n***@example.com",
  status: "pending",
  expiresAt: "2030-01-15T12:00:00Z",
};

function show(invitation: LinkInvitation, email = "nina@example.com") {
  const actions = {
    join: vi.fn().mockResolvedValue({}),
    dismiss: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
  };
  return {
    ...renderIntl(<InvitationCard invitation={invitation} email={email} {...actions} />),
    ...actions,
  };
}

describe("the invitation of a link", () => {
  it("names the company, the agency that manages it and the role before joining", async () => {
    const { user, join } = show(open);
    expect(
      screen.getByRole("heading", { name: "You were invited to Café Norte" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Agencia Horizonte manages Café Norte.")).toBeInTheDocument();
    expect(screen.getByText("You will enter as Member.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Join Café Norte" }));
    expect(join).toHaveBeenCalledTimes(1);
  });

  it("tells somebody else that it is not for them, and offers the other account instead of Join", () => {
    show(open, "raul@example.com");
    expect(
      screen.getByText(/is for n\*\*\*@example\.com and you are signed in as raul@example\.com/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Use another account" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Join/ })).toBeNull();
  });

  it("says that the link no longer works and only offers to close it", async () => {
    const { user, dismiss } = show({ ...open, status: "expired" });
    expect(
      screen.getByRole("heading", { name: "The invitation to Café Norte expired" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Join/ })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Got it" }));
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it("still lets a person join when the backend could not say what the link is", () => {
    show({ kind: "unknown" });
    expect(screen.getByRole("heading", { name: "You have an invitation" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Join" })).toBeInTheDocument();
  });
});
