"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import Link from "@/components/ui/link";
import { Button, cn, toast } from "@/components/ui";
import { sharedAction } from "../actions/sharing";
import { SHARED_FIRST, withNextPage, type SharedPage } from "../sharing-rules";
import { useShareError } from "./use-share-error";

/**
 * "Shared with me": the conversations of others I may read, the last shared first, each with who shares it. They go over
 * mine, where a long list does not hide them: only the first ones, and "See more" for the rest. Nothing while there are none.
 */
export function SharedList({
  first,
  currentId,
  onOpen,
}: {
  first: SharedPage;
  currentId: string | null;
  onOpen: () => void;
}) {
  const t = useTranslations("ai.share.withMe");
  const errorText = useShareError();
  const [page, setPage] = useState(first);
  const [read, setRead] = useState(1);
  // The one that is open is always in sight, also when it is not one of the first
  const [all, setAll] = useState(() =>
    first.rows.some((row, index) => row.id === currentId && index >= SHARED_FIRST),
  );
  const [pending, start] = useTransition();
  if (page.rows.length === 0) return null;
  const rows = all ? page.rows : page.rows.slice(0, SHARED_FIRST);
  const more = () => {
    if (!all) {
      setAll(true);
      return;
    }
    start(async () => {
      const result = await sharedAction(read + 1);
      if (result.ok === true) {
        setRead(read + 1);
        setPage((now) => withNextPage(now, result.page));
      } else toast({ title: errorText(result.view), tone: "danger" });
    });
  };
  return (
    <div className="flex flex-col gap-1" data-testid="chat-shared-list">
      <p className="m-0 px-2 text-xs font-semibold text-muted">{t("title")}</p>
      <ul className="m-0 flex list-none flex-col gap-0.5 p-0" aria-label={t("title")}>
        {rows.map((row) => (
          <li key={row.id}>
            <Link
              href={`/ai/chat/${row.id}`}
              aria-current={row.id === currentId ? "page" : undefined}
              onClick={onOpen}
              className={cn(
                "flex min-w-0 flex-col rounded-md px-2 py-1.5 text-sm text-text no-underline hover:bg-surface-2",
                row.id === currentId && "bg-accent-soft text-accent",
              )}
              data-testid="chat-shared-row"
            >
              <span className={cn("truncate", row.id === currentId && "font-semibold")}>
                {row.title}
              </span>
              <span className="truncate text-xs text-muted">
                {row.owner === null ? t("bySomeone") : t("by", { name: row.owner })}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {rows.length < page.total && (!all || page.rows.length < page.total) ? (
        <Button
          variant="ghost"
          size="sm"
          className="self-start max-md:min-h-11"
          loading={pending}
          onClick={more}
          data-testid="chat-shared-more"
        >
          {t("more")}
        </Button>
      ) : null}
    </div>
  );
}
