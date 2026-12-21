"use client";

import { SearchX } from "lucide-react";
import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import {
  PAGE_SIZES,
  buildTableHref,
  hasActiveFilters,
  pageCount,
  withChange,
  type TableState,
} from "@/lib/table";
import { Button } from "./button";
import { ColumnsMenu } from "./data-table-columns";
import { TableGrid } from "./data-table-grid";
import type { DataTableProps } from "./data-table-types";
import { CardList, FilterBar, SearchBox } from "./data-table-parts";
import { EmptyState } from "./empty-state";
import { ErrorState } from "./error-state";
import { Pagination } from "./pagination";
import { Select } from "./select";

const NO_SORT = "__none";
const LOAD_MORE_STEP = 25;
const MAX_LOAD = 200;

/**
 * The table of every list (specs/040-design-system.md, section 7). The server reads the URL, asks the backend and
 * hands over the rows; every control here only writes the URL (search, filters, sort, page, size, hidden columns).
 * Under 768 px the same data is shown as cards with the same search, filters, sort menu and "Load more".
 */
export function DataTable<T>(props: DataTableProps<T>) {
  const { label, rows, total, state, spec, columns, filters = [], selectable = false } = props;
  const t = useTranslations("ui.table");
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [searchKey, setSearchKey] = useState(0);

  const go = (change: Partial<TableState>) => {
    startTransition(() => {
      router.replace(buildTableHref(pathname, withChange(state, change), spec), { scroll: false });
    });
  };
  const clearAll = () => {
    setSearchKey((key) => key + 1);
    go({ q: "", filters: {} });
  };
  const setFilter = (id: string, value: string | null) => {
    const rest = Object.fromEntries(Object.entries(state.filters).filter(([name]) => name !== id));
    go({ filters: value === null ? rest : { ...rest, [id]: value } });
  };

  const ids = rows.map(props.rowId);
  const selectedIds = ids.filter((id) => chosen.has(id));
  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setChosen(next);
  };
  const clearSelection = () => {
    setChosen(new Set());
  };

  const visible = columns.filter((column) => !state.hidden.includes(column.id));
  const sortable = columns.filter((column) => column.sortKey !== undefined);
  const filtering = hasActiveFilters(state);
  // The order a list starts with may be of a field with no column (newest first): the menu says "default" then
  const sortValue = sortable.some((column) => column.sortKey === state.sort)
    ? `${state.sort ?? ""}:${state.order}`
    : NO_SORT;

  if (props.error === true) {
    return (
      <ErrorState
        title={t("errorTitle")}
        description={t("errorBody")}
        action={
          <Button
            variant="primary"
            onClick={() => {
              startTransition(() => {
                router.refresh();
              });
            }}
          >
            {t("tryAgain")}
          </Button>
        }
      />
    );
  }

  let body: ReactNode;
  if (rows.length === 0) {
    body = filtering ? (
      <EmptyState
        icon={SearchX}
        title={t("noResultsTitle")}
        description={t("noResultsBody")}
        action={
          <Button variant="secondary" onClick={clearAll}>
            {t("clearFilters")}
          </Button>
        }
      />
    ) : (
      <EmptyState {...props.empty} />
    );
  } else {
    body = (
      <>
        <div className="hidden md:block">
          <TableGrid
            label={label}
            pending={pending}
            rows={rows}
            columns={visible}
            state={state}
            onSort={go}
            selectable={selectable}
            chosen={chosen}
            onSelectAll={(all) => {
              setChosen(all ? new Set(ids) : new Set());
            }}
            onToggle={toggle}
            rowId={props.rowId}
            rowLabel={props.rowLabel}
            rowActions={props.rowActions}
          />
        </div>
        <div className="md:hidden">
          <div
            className={pending ? "pointer-events-none opacity-50 transition-opacity" : undefined}
          >
            <CardList
              label={label}
              rows={rows}
              columns={columns.filter((column) => !state.hidden.includes(column.id))}
              rowId={props.rowId}
              rowLabel={props.rowLabel}
              selected={selectable ? chosen : null}
              onToggle={toggle}
              rowActions={props.rowActions}
            />
          </div>
          {rows.length < total ? (
            <Button
              variant="secondary"
              className="mt-3 w-full"
              disabled={pending || state.size >= MAX_LOAD}
              onClick={() => {
                go({ size: Math.min(state.size + LOAD_MORE_STEP, MAX_LOAD) });
              }}
            >
              {t("loadMore", { shown: rows.length, total })}
            </Button>
          ) : null}
        </div>
      </>
    );
  }

  return (
    <section aria-label={label} className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="min-w-0 flex-[1_1_240px]">
          <SearchBox
            key={searchKey}
            value={state.q}
            placeholder={props.searchPlaceholder}
            onSearch={(q) => {
              go({ q });
            }}
          />
        </div>
        {sortable.length > 0 ? (
          // A whole line on a phone: «When, newest first» and longer columns are never cut
          <div className="w-full sm:w-52 md:hidden">
            <Select
              label={t("sortBy")}
              value={sortValue}
              options={[
                { value: NO_SORT, label: t("sortDefault") },
                ...sortable.flatMap((column) => [
                  {
                    value: `${column.sortKey ?? ""}:asc`,
                    label: t("sortAsc", { column: column.header }),
                  },
                  {
                    value: `${column.sortKey ?? ""}:desc`,
                    label: t("sortDesc", { column: column.header }),
                  },
                ]),
              ]}
              onValueChange={(value) => {
                if (value === NO_SORT) go({ sort: null, order: "asc" });
                else {
                  const [sort = "", order] = value.split(":");
                  go({ sort, order: order === "desc" ? "desc" : "asc" });
                }
              }}
            />
          </div>
        ) : null}
        <ColumnsMenu
          columns={columns}
          hidden={state.hidden}
          onChange={(hidden) => {
            go({ hidden });
          }}
        />
        {props.toolbar}
      </div>
      <FilterBar
        filters={filters}
        active={state.filters}
        onChange={setFilter}
        onClear={clearAll}
        showClear={filtering}
      />
      {selectable && selectedIds.length > 0 ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-md border border-accent/40 bg-accent-soft px-3.5 py-2 text-sm"
        >
          <span className="font-semibold">{t("selected", { count: selectedIds.length })}</span>
          {props.bulkActions?.(selectedIds, clearSelection)}
          <Button variant="ghost" size="sm" onClick={clearSelection} className="ms-auto">
            {t("clearSelection")}
          </Button>
        </div>
      ) : null}
      {body}
      {rows.length === 0 && !pending ? null : (
        <div className="max-md:hidden">
          <Pagination
            page={state.page}
            pageCount={pageCount(total, state.size)}
            total={total}
            size={state.size}
            sizes={props.sizes ?? PAGE_SIZES}
            disabled={pending}
            onPageChange={(page) => {
              go({ page });
            }}
            onSizeChange={(size) => {
              go({ size });
            }}
          />
        </div>
      )}
    </section>
  );
}
