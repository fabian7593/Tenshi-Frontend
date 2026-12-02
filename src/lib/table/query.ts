/**
 * The whole state of a table lives in the URL (specs/040-design-system.md, section 7): `q`, filters, `sort` and
 * `order`, `page`, `size` and the hidden columns (`hide`). These pure functions read it, write it back and turn it
 * into the query of the backend (Tenshi 2.1 list conventions).
 */

export const PAGE_SIZES = [10, 25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 200;
export const MAX_SEARCH_LENGTH = 200;

export type SortOrder = "asc" | "desc";
export type SearchParams = Record<string, string | string[] | undefined>;

export interface TableSpec {
  /** Columns the backend can sort by. */
  sorts: readonly string[];
  /** Names of the filter parameters (the backend takes them as they are). */
  filters: readonly string[];
  defaultSort?: { sort: string; order: SortOrder };
  defaultSize?: number;
}

export interface TableState {
  page: number;
  size: number;
  /** `null`: the default order of the backend. */
  sort: string | null;
  order: SortOrder;
  q: string;
  filters: Readonly<Record<string, string>>;
  /** Columns the person hid with the columns menu. */
  hidden: readonly string[];
}

const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

function positiveInt(value: string | undefined, fallback: number, max: number): number {
  if (value === undefined || !/^\d{1,6}$/.test(value)) return fallback;
  const parsed = Number(value);
  return parsed >= 1 ? Math.min(parsed, max) : fallback;
}

/** Reads the state from the query string. Anything unknown or out of range falls back to the default. */
export function parseTableState(params: SearchParams, spec: TableSpec): TableState {
  const sortParam = first(params.sort);
  const hasSort = sortParam !== undefined && spec.sorts.includes(sortParam);
  const orderParam = first(params.order);
  const filters: Record<string, string> = {};
  for (const name of spec.filters) {
    const value = first(params[name])?.trim();
    if (value !== undefined && value !== "" && value.length <= 100) filters[name] = value;
  }
  const hide = first(params.hide)
    ?.split(",")
    .map((item) => item.trim())
    .filter((item) => /^[A-Za-z0-9_-]{1,40}$/.test(item));
  return {
    page: positiveInt(first(params.page), 1, 100_000),
    size: positiveInt(first(params.size), spec.defaultSize ?? DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE),
    sort: hasSort ? sortParam : (spec.defaultSort?.sort ?? null),
    order:
      hasSort && (orderParam === "asc" || orderParam === "desc")
        ? orderParam
        : hasSort
          ? "asc"
          : (spec.defaultSort?.order ?? "asc"),
    q: (first(params.q) ?? "").trim().slice(0, MAX_SEARCH_LENGTH),
    filters,
    hidden: [...new Set(hide ?? [])],
  };
}

/** The address of a table state (defaults are left out so the URL stays short). */
export function buildTableHref(pathname: string, state: TableState, spec: TableSpec): string {
  const query = new URLSearchParams();
  if (state.q !== "") query.set("q", state.q);
  for (const [name, value] of Object.entries(state.filters)) query.set(name, value);
  const defaultSort = spec.defaultSort;
  const isDefaultSort =
    state.sort === (defaultSort?.sort ?? null) &&
    (state.sort === null || state.order === defaultSort?.order);
  if (!isDefaultSort) {
    if (state.sort !== null) {
      query.set("sort", state.sort);
      query.set("order", state.order);
    } else {
      query.set("sort", "");
    }
  }
  if (state.size !== (spec.defaultSize ?? DEFAULT_PAGE_SIZE)) query.set("size", String(state.size));
  if (state.page > 1) query.set("page", String(state.page));
  if (state.hidden.length > 0) query.set("hide", state.hidden.join(","));
  const text = query.toString();
  return text === "" ? pathname : `${pathname}?${text}`;
}

/** Parameters of the list call to the backend: `page`, `size`, `sort`, `order`, `q` and the filters. */
export function toBackendQuery(state: TableState): Record<string, string | number> {
  const query: Record<string, string | number> = { page: state.page, size: state.size };
  if (state.sort !== null) {
    query.sort = state.sort;
    query.order = state.order;
  }
  if (state.q !== "") query.q = state.q;
  return { ...query, ...state.filters };
}

export const pageCount = (total: number, size: number): number =>
  Math.max(1, Math.ceil(total / Math.max(1, size)));

/** Click on a column header: ascending, then descending, then back to the default order. */
export function nextSort(
  current: Pick<TableState, "sort" | "order">,
  column: string,
): Pick<TableState, "sort" | "order"> {
  if (current.sort !== column) return { sort: column, order: "asc" };
  if (current.order === "asc") return { sort: column, order: "desc" };
  return { sort: null, order: "asc" };
}

/** Value of `aria-sort` for a header. */
export function ariaSort(
  state: Pick<TableState, "sort" | "order">,
  column: string,
): "ascending" | "descending" | "none" {
  if (state.sort !== column) return "none";
  return state.order === "asc" ? "ascending" : "descending";
}

/** A change of search, filter, sort or size starts again from the first page. */
export function withChange(state: TableState, change: Partial<TableState>): TableState {
  const resetsPage = ["q", "filters", "sort", "order", "size"].some((key) => key in change);
  const page = change.page ?? (resetsPage ? 1 : state.page);
  return { ...state, ...change, page };
}

export const hasActiveFilters = (state: TableState): boolean =>
  state.q !== "" || Object.keys(state.filters).length > 0;
