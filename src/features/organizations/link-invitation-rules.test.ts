import { describe, expect, it } from "vitest";
import { hintOf, linkCase, showsLinkCard, type LinkInvitation } from "./link-invitation-rules";

const invitation = (changes: Partial<Extract<LinkInvitation, { kind: "found" }>> = {}) =>
  ({
    kind: "found",
    id: "12",
    company: "Acme Inc.",
    agency: null,
    role: "Member",
    emailHint: "i***@example.com",
    status: "pending",
    expiresAt: null,
    ...changes,
  }) satisfies LinkInvitation;

describe("the invitation of a link", () => {
  it("hides the name of an email as the backend does", () => {
    expect(hintOf(" Ivan.Invited@Example.com ")).toBe("i***@example.com");
  });

  it("is open for the invited account and for somebody who is not signed in yet", () => {
    expect(linkCase(invitation(), "ivan.invited@example.com")).toBe("open");
    expect(linkCase(invitation(), null)).toBe("open");
  });

  it("warns who signed in with another account before they press Join", () => {
    expect(linkCase(invitation(), "raul@example.com")).toBe("other");
    expect(linkCase(invitation(), "ivan@other.example")).toBe("other");
  });

  it("says that a link no longer works, whoever opens it", () => {
    for (const status of ["accepted", "expired", "canceled"] as const)
      expect(linkCase(invitation({ status }), "raul@example.com")).toBe(status);
    expect(linkCase({ kind: "gone" }, null)).toBe("gone");
    expect(linkCase({ kind: "unknown" }, "raul@example.com")).toBe("unknown");
  });

  it("shows once: in the list of the account, or apart when the list does not have it", () => {
    expect(showsLinkCard(null, [])).toBe(false);
    expect(showsLinkCard(invitation(), [{ id: "12" }])).toBe(false);
    expect(showsLinkCard(invitation(), [{ id: "13" }])).toBe(true);
    expect(showsLinkCard({ kind: "gone" }, [])).toBe(true);
    expect(showsLinkCard({ kind: "unknown" }, [{ id: "13" }])).toBe(false);
  });
});
