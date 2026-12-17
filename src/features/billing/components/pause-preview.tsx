"use client";

import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { joinSentences } from "@/lib/i18n/format";
import { pausePreviewOf, pausesNothing, type PlanOver } from "../plan-fit-rules";

/**
 * What going down to a plan that does not fit would pause, in the words of the owner: "2 people and 1 client workspace
 * will be paused. Nothing is deleted; they come back by themselves if you move up again." Pending invitations are
 * canceled first (an invitation is not data). The links let the owner choose beforehand what stays active.
 */
export function PausePreviewNote({
  planName,
  over,
}: {
  planName: string;
  over: readonly PlanOver[];
}) {
  const t = useTranslations("billing.pause");
  const locale = useLocale();
  const preview = pausePreviewOf(over);
  if (pausesNothing(preview))
    return (
      <p className="m-0 text-sm text-muted" data-testid="pause-preview" data-pauses="none">
        {t("fits", { name: planName })}
      </p>
    );
  const people = t("people", { count: preview.members });
  const workspaces = t("workspaces", { count: preview.workspaces });
  const things =
    preview.members > 0 && preview.workspaces > 0
      ? t("both", { people, workspaces })
      : preview.members > 0
        ? people
        : workspaces;
  const paused = preview.members + preview.workspaces;
  return (
    <div className="flex flex-col gap-2 text-sm" data-testid="pause-preview" data-pauses="some">
      {paused > 0 ? (
        <p className="m-0">
          <strong className="font-semibold">{t("line", { total: paused, things })}</strong>
          {joinSentences(["", t("nothingDeleted")], locale)}
        </p>
      ) : null}
      {preview.invitations > 0 ? (
        <p className="m-0">{t("invitations", { count: preview.invitations })}</p>
      ) : null}
      <span className="flex flex-wrap gap-x-4 gap-y-1">
        {preview.members > 0 || preview.invitations > 0 ? (
          <ChooseLink href="/org/members">{t("chooseMembers")}</ChooseLink>
        ) : null}
        {preview.workspaces > 0 ? (
          <ChooseLink href="/org/clients">{t("chooseClients")}</ChooseLink>
        ) : null}
      </span>
    </div>
  );
}

function ChooseLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 font-medium text-text underline underline-offset-4 focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
      <ArrowRight className="size-3.5" aria-hidden="true" />
    </Link>
  );
}
