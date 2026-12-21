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
 * what it is. The name is never cut here. In the menu it takes two lines; `compact` is one line of small text, for the
 * top of the phone. It says only what is not said already: with the whole name next to it (`beside`) it is just «Client
 * of Agencia Horizonte», and nothing for a company like any other. Nothing in a SaaS without companies.
 */
export function SpaceLine({
  space,
  beside,
  compact = false,
  className,
}: {
  space: WorkSpace | null | undefined;
  /** The name that is next to this line, whole: the word of the logo, or the button of the companies. */
  beside?: string | undefined;
  compact?: boolean;
  className?: string;
}) {
  const textOf = useSpaceText();
  if (space === null || space === undefined) return null;
  const { name, kind } = textOf(space);
  const said = beside === name;
  if (said && space.kind === "company") return null;
  if (compact) {
    return (
      <p
        data-testid="space-line"
        className={cn("m-0 min-w-0 break-words text-xs text-muted", className)}
      >
        {said ? null : <span className="font-semibold text-text">{name}</span>}
        {said ? kind : ` · ${kind}`}
      </p>
    );
  }
  const Icon = ICONS[space.kind] ?? Building2;
  return (
    <div data-testid="space-line" className={cn("flex min-w-0 gap-3 px-3", className)}>
      <Icon aria-hidden="true" className="mt-px size-[18px] shrink-0 text-accent" />
      <span className="flex min-w-0 flex-col">
        {said ? null : (
          <span className="break-words text-sm font-semibold leading-snug text-text">{name}</span>
        )}
        <span className="break-words text-xs leading-5 text-muted">{kind}</span>
      </span>
    </div>
  );
}
