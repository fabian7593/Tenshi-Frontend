import { List } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge, EmptyState } from "@/components/ui";
import Link from "@/components/ui/link";
import type { PlatformList } from "../rules";

/** The lists of the platform, one card each: its name, how many options it has, and whether no form uses it. */
export function ListCards({ lists }: { lists: readonly PlatformList[] }) {
  const t = useTranslations("lists");
  if (lists.length === 0)
    return <EmptyState icon={List} title={t("empty.title")} description={t("empty.body")} />;
  return (
    <ul
      className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3"
      data-testid="platform-lists"
    >
      {lists.map((list) => (
        <li key={list.type} className="min-w-0">
          <Link
            href={`/platform/lists/${encodeURIComponent(list.type)}`}
            className="flex h-full min-h-14 flex-col gap-1.5 rounded-lg border border-border bg-surface p-4 text-text no-underline transition-[border-color,background-color] duration-[var(--duration)] hover:border-accent hover:bg-surface-hover"
          >
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 break-words text-sm font-semibold">{list.name}</span>
              {list.used ? null : <Badge>{t("unused")}</Badge>}
            </span>
            {list.description === null ? null : (
              <span className="text-[13px] text-muted">{list.description}</span>
            )}
            <span className="text-[13px] text-muted">{t("count", { count: list.items })}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
