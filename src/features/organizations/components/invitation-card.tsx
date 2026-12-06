"use client";

import { MailOpen } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useActionState, useState, useTransition } from "react";
import { Button, InlineAlert, initialsOf, submitKeeping } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { CompanyState } from "../schemas";

const CARD = "flex flex-col gap-3 rounded-lg border border-border bg-surface p-4";

/**
 * The invitation the person opened from the email link (its token waits in a cookie): join it, or leave it for later.
 * The company's name is not shown because the backend only tells it to someone who already belongs.
 */
export function InvitationCard({
  join,
  dismiss,
}: {
  join: (previous: CompanyState, formData: FormData) => Promise<CompanyState>;
  dismiss: () => Promise<void>;
}) {
  const t = useTranslations("organizations.invitation");
  const errors = useErrorText();
  const [state, action, pending] = useActionState<CompanyState, FormData>(join, {});
  const [leaving, startTransition] = useTransition();
  return (
    <section aria-labelledby="invitation-title" className={`${CARD} border-accent bg-accent-soft`}>
      <div className="flex items-start gap-3">
        <MailOpen className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="invitation-title" className="font-display text-base font-semibold">
            {t("title")}
          </h2>
          <p className="text-sm text-muted">{t("body")}</p>
        </div>
      </div>
      {state.view === undefined ? null : (
        <InlineAlert tone="danger">{errors.text(state.view)}</InlineAlert>
      )}
      <form onSubmit={submitKeeping(action)} className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" loading={pending}>
          {t("join")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          loading={leaving}
          onClick={() => {
            startTransition(() => dismiss());
          }}
        >
          {t("dismiss")}
        </Button>
      </form>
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
