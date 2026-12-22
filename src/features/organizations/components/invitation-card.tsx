"use client";

import { MailOpen } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useActionState, useState, useTransition } from "react";
import { Button, InlineAlert, initialsOf, submitKeeping } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { linkCase, type LinkInvitation } from "../link-invitation-rules";
import type { CompanyState } from "../schemas";

const CARD = "flex flex-col gap-3 rounded-lg border border-border bg-surface p-4";

/**
 * The invitation the person opened from the email link (its token waits in a cookie): it names the company, and joins it
 * or leaves it for later. When it cannot be joined (another account, or a link that no longer works) it says so first,
 * with what to do.
 */
export function InvitationCard({
  invitation,
  email,
  join,
  dismiss,
  signOut,
}: {
  invitation: LinkInvitation;
  /** The email of the account that is signed in. */
  email: string;
  join: (previous: CompanyState, formData: FormData) => Promise<CompanyState>;
  dismiss: () => Promise<void>;
  signOut: () => Promise<void>;
}) {
  const t = useTranslations("organizations.invitation");
  const link = useTranslations("organizations.linkInvitation");
  const format = useFormatter();
  const errors = useErrorText();
  const [state, action, pending] = useActionState<CompanyState, FormData>(join, {});
  const [leaving, startTransition] = useTransition();
  const now = linkCase(invitation, email);
  const found = invitation.kind === "found" ? invitation : null;
  const company = found?.company ?? "";
  const details =
    found === null || now !== "open"
      ? []
      : [
          found.agency === null ? null : link("agency", { agency: found.agency, company }),
          found.role === null ? null : link("role", { role: found.role }),
          found.expiresAt === null
            ? null
            : t("expires", {
                date: format.dateTime(new Date(found.expiresAt), { dateStyle: "medium" }),
              }),
        ].filter((line) => line !== null);
  const body =
    now === "unknown"
      ? t("body")
      : now === "open"
        ? null
        : link(`${now}.body`, { company, hint: found?.emailHint ?? "", email });
  const later = (
    <Button
      type="button"
      variant={now === "open" || now === "unknown" || now === "other" ? "ghost" : "secondary"}
      loading={leaving}
      onClick={() => {
        startTransition(() => dismiss());
      }}
    >
      {now === "open" || now === "unknown" || now === "other" ? t("dismiss") : link("close")}
    </Button>
  );
  return (
    <section
      aria-labelledby="invitation-title"
      className={`${CARD} border-accent bg-accent-soft`}
      data-testid="link-invitation"
    >
      <div className="flex items-start gap-3">
        <MailOpen className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="invitation-title" className="font-display text-base font-semibold break-words">
            {now === "unknown"
              ? t("title")
              : now === "open" || now === "other"
                ? link("title", { company })
                : link(`${now}.title`, { company })}
          </h2>
          {body === null ? null : <p className="text-sm break-words text-muted">{body}</p>}
          {details.map((line) => (
            <p key={line} className="text-sm break-words text-muted">
              {line}
            </p>
          ))}
        </div>
      </div>
      {state.view === undefined ? null : (
        <InlineAlert tone="danger">{errors.text(state.view)}</InlineAlert>
      )}
      {now === "other" ? (
        <form action={signOut} className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary">
            {link("useOther")}
          </Button>
          {later}
        </form>
      ) : (
        <form onSubmit={submitKeeping(action)} className="flex flex-wrap gap-2">
          {now === "open" || now === "unknown" ? (
            <Button type="submit" variant="primary" loading={pending}>
              {found === null ? t("join") : t("joinCompany", { name: company })}
            </Button>
          ) : null}
          {later}
        </form>
      )}
    </section>
  );
}

export interface InvitationItem {
  id: string;
  organizationName: string;
  roleLabel: string;
  invitedBy: string | null;
  expiresAt: string | null;
}

/** One invitation of the list of the account: who invited, the role, when it expires, and a button to join. */
function InvitationRow({
  item,
  join,
}: {
  item: InvitationItem;
  join: (id: string) => Promise<CompanyState>;
}) {
  const t = useTranslations("organizations.invitation");
  const format = useFormatter();
  const errors = useErrorText();
  const [pending, startTransition] = useTransition();
  const [failure, setFailure] = useState<CompanyState["view"]>(undefined);
  const role = item.roleLabel === "" ? null : item.roleLabel;
  const who =
    item.invitedBy === null
      ? role === null
        ? null
        : t("asRole", { role })
      : role === null
        ? t("invitedBy", { name: item.invitedBy })
        : t("invitedByAs", { name: item.invitedBy, role });
  const expires =
    item.expiresAt === null
      ? null
      : t("expires", { date: format.dateTime(new Date(item.expiresAt), { dateStyle: "medium" }) });
  return (
    <li className={CARD} data-testid="my-invitation">
      <div className="flex flex-wrap items-center gap-3">
        <span
          aria-hidden="true"
          className="grid size-[30px] shrink-0 place-items-center rounded-md bg-accent text-xs font-bold text-accent-contrast"
        >
          {initialsOf(item.organizationName)}
        </span>
        <div className="min-w-0 flex-1 basis-48">
          <b className="block break-words">{item.organizationName}</b>
          {who === null ? null : <div className="text-xs text-muted">{who}</div>}
          {expires === null ? null : <div className="text-xs text-muted">{expires}</div>}
        </div>
        <Button
          variant="primary"
          loading={pending}
          aria-label={t("joinCompany", { name: item.organizationName })}
          onClick={() => {
            setFailure(undefined);
            startTransition(async () => {
              const result = await join(item.id);
              setFailure(result.view);
            });
          }}
        >
          {t("join")}
        </Button>
      </div>
      {failure === undefined ? null : (
        <InlineAlert tone="danger">{errors.text(failure)}</InlineAlert>
      )}
    </li>
  );
}

/** The invitations waiting for the account, one card each (`GET /me/invitations`). */
export function InvitationList({
  items,
  join,
}: {
  items: readonly InvitationItem[];
  join: (id: string) => Promise<CompanyState>;
}) {
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {items.map((item) => (
        <InvitationRow key={item.id} item={item} join={join} />
      ))}
    </ul>
  );
}
