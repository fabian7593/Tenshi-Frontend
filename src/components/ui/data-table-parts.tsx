"use client";

import { MoreHorizontal, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "./button";
import { Checkbox } from "./checkbox";
import { cn } from "./cn";
import type { DataColumn, DataFilter } from "./data-table-types";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "./dropdown-menu";
import { HScroll } from "./h-scroll";
import { IconButton } from "./icon-button";
import { Select } from "./select";
import { Skeleton } from "./skeleton";
import type { TableState } from "@/lib/table";

const ALL = "__all";

/** The search box: it writes `q` to the URL half a second after the person stops typing. */
export function SearchBox({
  value,
  placeholder,
  onSearch,
}: {
  value: string;
  placeholder: string;
  onSearch: (q: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  // The last text that was searched, by this box or by the address (the Back button): it is not searched again
  const sent = useRef(value.trim());
  useEffect(() => {
    sent.current = value.trim();
  }, [value]);
  useEffect(() => {
    const q = draft.trim();
    if (q === sent.current) return;
    const timer = setTimeout(() => {
      sent.current = q;
      onSearch(q);
    }, 350);
    return () => {
      clearTimeout(timer);
    };
    // The search runs when the text changes, not when the callback changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);
  return (
    <input
      type="search"
      value={draft}
      aria-label={placeholder}
      placeholder={placeholder}
      autoComplete="off"
      onChange={(event) => {
        setDraft(event.target.value);
      }}
      className="h-11 w-full min-w-0 rounded-md border border-border bg-surface-2 px-3.5 text-[15px] text-text placeholder:text-muted/80 transition-colors duration-[var(--duration)] hover:border-accent"
    />
  );
}

/** One select per filter plus the removable chips of the active ones. */
export function FilterBar({
  filters,
  active,
  onChange,
  onClear,
  showClear,
}: {
  filters: readonly DataFilter[];
  active: TableState["filters"];
  onChange: (id: string, value: string | null) => void;
  onClear: () => void;
  showClear: boolean;
}) {
  const t = useTranslations("ui.table");
  if (filters.length === 0) return null;
  return (
    <HScroll label={t("filters")}>
      <div className="flex w-max items-center gap-2 py-0.5">
        {filters.map((filter) => (
          <div key={filter.id} className="min-w-44 max-w-72 shrink-0">
            <Select
              label={filter.label}
              value={active[filter.id] ?? ALL}
              options={[
                { value: ALL, label: filter.all ?? t("filterAll", { name: filter.label }) },
                ...filter.options,
              ]}
              onValueChange={(value) => {
                onChange(filter.id, value === ALL ? null : value);
              }}
            />
          </div>
        ))}
        {filters
          .filter((filter) => active[filter.id] !== undefined)
          .map((filter) => {
            const value = active[filter.id] ?? "";
            const text = filter.options.find((option) => option.value === value)?.label ?? value;
            return (
              <button
                key={filter.id}
                type="button"
                aria-label={t("removeFilter", { name: filter.label, value: text })}
                onClick={() => {
                  onChange(filter.id, null);
                }}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-accent-soft px-3 text-[13px] font-semibold text-accent transition-[background-color,box-shadow,transform] duration-[var(--duration)] hover:shadow-[inset_0_0_0_1px_var(--accent)] active:translate-y-px motion-reduce:active:translate-y-0"
              >
                {filter.label}: {text}
                <X className="size-3.5" aria-hidden="true" />
              </button>
            );
          })}
        {showClear ? (
          <Button variant="ghost" size="sm" onClick={onClear} className="shrink-0">
            {t("clearFilters")}
          </Button>
        ) : null}
      </div>
    </HScroll>
  );
}

/** The menu of a row: the caller brings the items. */
export function RowMenu({ label, children }: { label: string; children: ReactNode }) {
  const t = useTranslations("ui.table");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton label={t("rowActions", { name: label })} variant="ghost" tooltip={false}>
          <MoreHorizontal aria-hidden="true" />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent>{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The menu of a row, or nothing when the row has no actions for this person (the caller returns `null`): an empty
 * menu would only open a box with nothing in it.
 */
export function RowActions({ label, actions }: { label: string; actions: ReactNode }) {
  if (actions === null || actions === undefined || actions === false) return null;
  return <RowMenu label={label}>{actions}</RowMenu>;
}

/** Rows that look like the table while the next page comes. */
export function SkeletonRows({ columns, rows = 6 }: { columns: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, index) => (
        <tr key={index} className="border-t border-border">
          {Array.from({ length: columns }, (_, column) => (
            <td key={column} className="px-4 py-3.5">
              <Skeleton className="h-4 w-full max-w-40" />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function SkeletonCards({ count = 4 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <li key={index} className="rounded-lg border border-border bg-surface p-4">
          <Skeleton className="mb-3 h-5 w-2/3" />
          <Skeleton className="h-4 w-full" />
        </li>
      ))}
    </>
  );
}

/** The cards of phones: the same data as the table, one card per row. */
export function CardList<T>({
  label,
  rows,
  columns,
  rowId,
  rowLabel,
  selected,
  onToggle,
  rowActions,
}: {
  label: string;
  rows: readonly T[];
  columns: readonly DataColumn<T>[];
  rowId: (row: T) => string;
  rowLabel: (row: T) => string;
  selected: ReadonlySet<string> | null;
  onToggle: (id: string) => void;
  rowActions?: (row: T) => ReactNode;
}) {
  const t = useTranslations("ui.table");
  const title = columns.find((column) => column.card === "title") ?? columns[0];
  const details = columns.filter(
    (column) => column !== title && column.card !== "hidden" && column.card !== "title",
  );
  return (
    <ul aria-label={label} className="m-0 flex list-none flex-col gap-3 p-0">
      {rows.map((row) => {
        const id = rowId(row);
        return (
          <li
            key={id}
            className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 shadow-soft"
          >
            <div className="flex items-start gap-2">
              {selected === null ? null : (
                <Checkbox
                  aria-label={t("selectRow", { name: rowLabel(row) })}
                  checked={selected.has(id)}
                  onChange={() => {
                    onToggle(id);
                  }}
                />
              )}
              <div className="min-w-0 flex-1 text-[15px] font-semibold">{title?.cell(row)}</div>
              {rowActions === undefined ? null : (
                <RowActions label={rowLabel(row)} actions={rowActions(row)} />
              )}
            </div>
            <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
              {details.map((column) => (
                <div key={column.id} className="contents">
                  <dt className="text-muted">{column.header}</dt>
                  <dd className={cn("m-0 min-w-0 break-words text-end")}>{column.cell(row)}</dd>
                </div>
              ))}
            </dl>
          </li>
        );
      })}
    </ul>
  );
}
