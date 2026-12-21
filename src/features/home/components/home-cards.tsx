import type { ReactNode } from "react";
import Link from "@/components/ui/link";
import { iconFor } from "@/components/shell/icons";

export interface HomeCard {
  href: string;
  icon: string;
  title: string;
  /** What the page is for, in one sentence; the pages of a new module may have none. */
  body: string | null;
}

/** What the person can do, one card per page: the whole card is the link. */
export function HomeCards({
  title,
  cards,
}: {
  title: string;
  cards: readonly HomeCard[];
}): ReactNode {
  if (cards.length === 0) return null;
  return (
    <section aria-labelledby="home-cards" className="flex flex-col gap-3">
      <h2 id="home-cards" className="text-[15px] font-semibold">
        {title}
      </h2>
      <ul
        data-testid="home-cards"
        className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3"
      >
        {cards.map(({ href, icon, title: name, body }) => {
          const Icon = iconFor(icon);
          return (
            <li key={href} className="min-w-0">
              <Link
                href={href}
                className="flex h-full min-h-14 items-start gap-3 rounded-lg border border-border bg-surface p-4 text-text no-underline transition-[border-color,background-color] duration-[var(--duration)] hover:border-accent hover:bg-surface-hover"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-md bg-accent-soft text-accent">
                  <Icon className="size-[18px]" aria-hidden="true" />
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm font-semibold">{name}</span>
                  {body === null ? null : <span className="text-[13px] text-muted">{body}</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
