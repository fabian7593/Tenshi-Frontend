"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { TableState } from "@/lib/table";
import { Checkbox } from "./checkbox";
import { cn } from "./cn";
import { HeaderCell } from "./data-table-columns";
import { RowActions } from "./data-table-parts";
import { PRIORITY_CLASS, type DataColumn } from "./data-table-types";
import { HScroll } from "./h-scroll";

export interface TableGridProps<T> {
  label: string;
  pending: boolean;
  rows: readonly T[];
  /** The columns that are shown (the hidden ones are already out). */
  columns: readonly DataColumn<T>[];
  state: TableState;
  onSort: (change: Pick<TableState, "sort" | "order">) => void;
  selectable: boolean;
  chosen: ReadonlySet<string>;
  onSelectAll: (all: boolean) => void;
  onToggle: (id: string) => void;
  rowId: (row: T) => string;
  rowLabel: (row: T) => string;
  rowActions?: (row: T) => ReactNode;
}

/** The table of computers and tablets (768 px and up). Low-priority columns hide first as the screen narrows. */
export function TableGrid<T>({
  label,
  pending,
  rows,
  columns: visible,
  state,
  onSort,
  selectable,
  chosen,
  onSelectAll,
  onToggle: toggle,
  rowId,
  rowLabel,
  rowActions,
}: TableGridProps<T>) {
  const t = useTranslations("ui.table");
  const selectedCount = rows.filter((row) => chosen.has(rowId(row))).length;
  return (
    <HScroll label={label} wheel={false} className="rounded-lg border border-border bg-surface">
      <table aria-label={label} aria-busy={pending} className="w-full border-collapse text-sm">
        <thead>
          <tr className="text-start text-[13px] text-muted">
            {selectable ? (
              <th scope="col" className="w-12 px-4 py-3">
                <Checkbox
                  aria-label={t("selectAll")}
                  checked={rows.length > 0 && selectedCount === rows.length}
                  ref={(element) => {
                    if (element)
                      element.indeterminate = selectedCount > 0 && selectedCount < rows.length;
                  }}
                  onChange={(event) => {
                    onSelectAll(event.target.checked);
                  }}
                />
              </th>
            ) : null}
            {visible.map((column) => (
              <HeaderCell key={column.id} column={column} state={state} onSort={onSort} />
            ))}
            {rowActions === undefined ? null : (
              <th scope="col" className="w-14 px-2 py-3">
                <span className="sr-only">{t("actions")}</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody
          className={cn(
            "transition-opacity duration-[var(--duration)]",
            pending && "pointer-events-none opacity-50",
          )}
        >
          {
            // While the next page loads, the rows stay (dimmed): the table keeps its height and does not jump.
            rows.map((row) => {
              const id = rowId(row);
              return (
                <tr
                  key={id}
                  aria-selected={selectable ? chosen.has(id) : undefined}
                  className="border-t border-border transition-colors duration-[var(--duration)] hover:bg-surface-2/60"
                >
                  {selectable ? (
                    <td className="px-4 py-2">
                      <Checkbox
                        aria-label={t("selectRow", { name: rowLabel(row) })}
                        checked={chosen.has(id)}
                        onChange={() => {
                          toggle(id);
                        }}
                      />
                    </td>
                  ) : null}
                  {visible.map((column) => (
                    <td
                      key={column.id}
                      className={cn("px-4 py-3 align-middle", PRIORITY_CLASS[column.priority ?? 1])}
                    >
                      {column.cell(row)}
                    </td>
                  ))}
                  {rowActions === undefined ? null : (
                    <td className="px-2 py-1.5 text-end">
                      <RowActions label={rowLabel(row)} actions={rowActions(row)} />
                    </td>
                  )}
                </tr>
              );
            })
          }
        </tbody>
      </table>
    </HScroll>
  );
}
