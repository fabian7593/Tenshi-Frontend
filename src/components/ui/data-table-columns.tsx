"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, Columns3 } from "lucide-react";
import { useTranslations } from "next-intl";
import { ariaSort, nextSort, type TableState } from "@/lib/table";
import { Button } from "./button";
import { cn } from "./cn";
import { PRIORITY_CLASS, type DataColumn } from "./data-table-types";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "./dropdown-menu";

function SortIcon({ order, active }: { order: TableState["order"]; active: boolean }) {
  const Icon = !active ? ArrowUpDown : order === "asc" ? ArrowUp : ArrowDown;
  return <Icon className={cn("size-3.5", !active && "opacity-50")} aria-hidden="true" />;
}

export function HeaderCell<T>({
  column,
  state,
  onSort,
}: {
  column: DataColumn<T>;
  state: TableState;
  onSort: (change: Pick<TableState, "sort" | "order">) => void;
}) {
  const className = cn("px-4 py-3 text-start font-semibold", PRIORITY_CLASS[column.priority ?? 1]);
  if (column.sortKey === undefined) {
    return (
      <th scope="col" className={className}>
        {column.header}
      </th>
    );
  }
  const key = column.sortKey;
  const active = state.sort === key;
  return (
    <th scope="col" aria-sort={ariaSort(state, key)} className={className}>
      <button
        type="button"
        onClick={() => {
          onSort(nextSort(state, key));
        }}
        className="-mx-1.5 inline-flex min-h-9 items-center gap-1.5 rounded-sm px-1.5 font-semibold transition-colors duration-[var(--duration)] hover:bg-surface-hover hover:text-text active:bg-surface-2"
      >
        {column.header}
        <SortIcon order={state.order} active={active} />
      </button>
    </th>
  );
}

export function ColumnsMenu<T>({
  columns,
  hidden,
  onChange,
}: {
  columns: readonly DataColumn<T>[];
  hidden: readonly string[];
  onChange: (hidden: string[]) => void;
}) {
  const t = useTranslations("ui.table");
  const optional = columns.filter((column) => column.fixed !== true);
  if (optional.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" className="max-md:hidden">
          <Columns3 aria-hidden="true" />
          {t("columns")}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel>{t("visibleColumns")}</DropdownMenuLabel>
        {optional.map((column) => (
          <DropdownMenuCheckboxItem
            key={column.id}
            checked={!hidden.includes(column.id)}
            onSelect={(event) => {
              event.preventDefault();
            }}
            onCheckedChange={(checked) => {
              onChange(checked ? hidden.filter((id) => id !== column.id) : [...hidden, column.id]);
            }}
          >
            {column.header}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
