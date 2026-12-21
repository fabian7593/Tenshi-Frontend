"use client";

import { Building2, LayoutDashboard, UserPlus, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/components/ui";
import type { WorkSpace } from "@/lib/session";

const ICONS: Partial<Record<WorkSpace["kind"], LucideIcon>> = {
  platform: LayoutDashboard,
  none: UserPlus,
};

/** The name of the space and what it is: «Café Norte» and «Client of Agencia Horizonte». */
export function useSpaceText(): (space: WorkSpace) => { name: string; kind: string } {
  const t = useTranslations("shell.space");
  return (space) => {
    if (space.kind === "platform") return { name: t("platform"), kind: t("platformNote") };
    if (space.kind === "none") return { name: t("none"), kind: t("noneNote") };
    const name = space.name ?? "";
    if (space.kind === "client") return { name, kind: t("client", { agency: space.agency ?? "" }) };
    return { name, kind: t(space.kind) };
  };
}

/**
 * In which company the person is working, always in sight: the real name of the space (a brand may show another one) and
 * what it is. The name is never cut. In the menu it takes two lines; `compact` is one line of small text, for the top of
 * the phone. Nothing in a SaaS without companies.
 */
export function SpaceLine({
  space,
  brand,
  compact = false,
  className,
}: {
  space: WorkSpace | null | undefined;
  /** The word next to the logo: when it already is the name of the company, the name is not said twice. */
  brand?: string;
  compact?: boolean;
  className?: string;
}) {
  const textOf = useSpaceText();
  if (space === null || space === undefined) return null;
  const { name, kind } = textOf(space);
  if (compact) {
    return (
      <p
        data-testid="space-line"
        className={cn("m-0 min-w-0 break-words text-xs text-muted", className)}
      >
        <span className="font-semibold text-text">{name}</span>
        {` · ${kind}`}
      </p>
    );
  }
  const Icon = ICONS[space.kind] ?? Building2;
  return (
    <div data-testid="space-line" className={cn("flex min-w-0 items-start gap-3 px-3", className)}>
      <Icon aria-hidden="true" className="mt-0.5 size-[18px] shrink-0 text-accent" />
      <span className="flex min-w-0 flex-col">
        <span
          className={cn(
            "break-words text-sm font-semibold leading-snug text-text",
            brand === name && "sr-only",
          )}
        >
          {name}
        </span>
        <span className="break-words text-xs leading-snug text-muted">{kind}</span>
      </span>
    </div>
  );
}
