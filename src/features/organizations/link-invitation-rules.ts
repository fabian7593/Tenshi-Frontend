import type { InvitationStatus } from "./invitations-rules";

/** The invitation of the link a person opened, as the backend tells it to whoever holds the link. */
export type LinkInvitation =
  | { kind: "unknown" }
  | { kind: "gone" }
  | {
      kind: "found";
      id: string;
      company: string;
      agency: string | null;
      role: string | null;
      /** The invited email with its name hidden: `n***@example.com`. */
      emailHint: string;
      status: InvitationStatus;
      expiresAt: string | null;
    };

/** The same hint the backend makes of an email. */
export const hintOf = (email: string): string => {
  const address = email.trim().toLowerCase();
  return `${address.slice(0, 1)}***${address.slice(address.lastIndexOf("@"))}`;
};

/**
 * What to say about the link. `other`: the person signed in with an account that is not the invited one (the hint is
 * enough to know it; when two emails share a hint the backend still refuses on joining). `signedInAs` is `null` when
 * nobody is signed in.
 */
export function linkCase(
  invitation: LinkInvitation,
  signedInAs: string | null,
): "unknown" | "gone" | "accepted" | "expired" | "canceled" | "other" | "open" {
  if (invitation.kind !== "found") return invitation.kind;
  if (invitation.status !== "pending") return invitation.status;
  return signedInAs !== null && hintOf(signedInAs) !== invitation.emailHint ? "other" : "open";
}

/**
 * The card of the link shows apart from the list of the account, except when that list already has the same invitation
 * (or may have it: the backend did not say which one the link is).
 */
export const showsLinkCard = (
  invitation: LinkInvitation | null,
  listed: readonly { id: string }[],
): boolean =>
  invitation !== null &&
  (invitation.kind === "found"
    ? listed.every((item) => item.id !== invitation.id)
    : listed.length === 0);
