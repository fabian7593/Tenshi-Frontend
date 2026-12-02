"use client";

import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import { buildTableHref, withChange, type TableState } from "@/lib/table";
import { AUDIT_TABLE } from "../schemas";

/** From and to dates of the log. They are filters of the table, so they live in the URL like the others. */
export function AuditDates({ state }: { state: TableState }) {
  const t = useTranslations("audit");
  const router = useRouter();
  const pathname = usePathname();
  const [, startTransition] = useTransition();
  const set = (name: "from" | "to", value: string) => {
    const rest = Object.fromEntries(Object.entries(state.filters).filter(([key]) => key !== name));
    const filters = value === "" ? rest : { ...rest, [name]: value };
    startTransition(() => {
      router.replace(buildTableHref(pathname, withChange(state, { filters }), AUDIT_TABLE), {
        scroll: false,
      });
    });
  };
  const input =
    "h-11 rounded-md border border-border bg-surface-2 px-3 text-sm text-text transition-colors duration-[var(--duration)] hover:border-accent";
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-2 text-sm text-muted">
        {t("from")}
        <input
          type="date"
          className={input}
          defaultValue={state.filters.from?.slice(0, 10)}
          onChange={(event) => {
            set("from", event.target.value);
          }}
        />
      </label>
      <label className="flex items-center gap-2 text-sm text-muted">
        {t("to")}
        <input
          type="date"
          className={input}
          defaultValue={state.filters.to?.slice(0, 10)}
          onChange={(event) => {
            set("to", event.target.value);
          }}
        />
      </label>
    </div>
  );
}
