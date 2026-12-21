"use client";

import { Megaphone, Plus } from "lucide-react";
import Link from "@/components/ui/link";
import { usePathname, useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  LoadError,
  Pagination,
} from "@/components/ui";
import { languageName } from "@/lib/i18n/languages";
import type { Announcement, AnnouncementStatus } from "../dal/email";

const TONE: Record<AnnouncementStatus, "neutral" | "accent" | "success" | "warning"> = {
  queued: "neutral",
  sending: "accent",
  sent: "success",
  failed: "warning",
};

/** The announcements sent, the newest first, with the one main action of the screen: "New announcement". */
export function AnnouncementList({
  rows,
  total,
  page,
  size,
  error,
}: {
  rows: readonly Announcement[];
  total: number;
  page: number;
  size: number;
  error: boolean;
}) {
  const t = useTranslations("email.announcements");
  const format = useFormatter();
  const router = useRouter();
  const pathname = usePathname();
  const newButton = (
    <Button asChild variant="primary">
      <Link href="/platform/email/new">
        <Plus aria-hidden="true" className="size-4" />
        {t("new")}
      </Link>
    </Button>
  );
  const audienceOf = (row: Announcement): string =>
    row.audience === "everyone"
      ? t("audience.everyone")
      : t(`audience.${row.audience}`, { count: row.chosen });

  return (
    <Card data-testid="announcements">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>{t("title")}</CardTitle>
          {rows.length > 0 ? newButton : null}
        </div>
        <p className="text-sm text-muted">{t("description")}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {error ? (
          <LoadError />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Megaphone}
            heading="h2"
            title={t("empty.title")}
            description={t("empty.body")}
            action={newButton}
          />
        ) : (
          <>
            <ul className="flex flex-col divide-y divide-border">
              {rows.map((row) => (
                <li
                  key={row.id}
                  data-announcement={row.id}
                  className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 break-words text-sm font-medium">{row.subject}</p>
                    <Badge tone={TONE[row.status]}>{t(`status.${row.status}`)}</Badge>
                  </div>
                  <p className="text-[13px] text-muted">
                    {t("line", {
                      when: format.dateTime(new Date(row.createdAt), {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }),
                      audience: audienceOf(row),
                      languages: format.list(row.languages.map(languageName)),
                    })}
                  </p>
                  <p className="text-[13px] text-muted">
                    {t("progress", { sent: row.sent, recipients: row.recipients })}
                  </p>
                </li>
              ))}
            </ul>
            {total > size ? (
              <Pagination
                page={page}
                pageCount={Math.max(1, Math.ceil(total / size))}
                total={total}
                size={size}
                sizes={[size]}
                onPageChange={(next) => {
                  router.push(next <= 1 ? pathname : `${pathname}?page=${next}`, {
                    scroll: false,
                  });
                }}
                onSizeChange={() => undefined}
              />
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
