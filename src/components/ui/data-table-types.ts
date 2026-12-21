import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { TableSpec, TableState } from "@/lib/table";

export type ColumnPriority = 1 | 2 | 3 | 4;

export interface DataColumn<T> {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Name of the backend column to sort by; it makes the header sortable. */
  sortKey?: string;
  /** 1: always shown. 2, 3 and 4 hide first as the screen gets narrower (1024, 1280 and 1536 px). */
  priority?: ColumnPriority;
  /** Stays in the columns menu as a fixed entry (it cannot be hidden). */
  fixed?: boolean;
  /** In the cards of phones: the main line, a detail line (default) or left out. */
  card?: "title" | "detail" | "hidden";
}

export interface DataFilter {
  /** Name of the query parameter. */
  id: string;
  label: string;
  options: readonly { value: string; label: string }[];
  /** What it says while nothing is chosen, when "{label}: all" would not be true. */
  all?: string;
}

export interface DataTableProps<T> {
  /** Accessible name of the table. */
  label: string;
  rows: readonly T[];
  total: number;
  state: TableState;
  spec: TableSpec;
  rowId: (row: T) => string;
  /** Name of the row for screen readers ("Actions for Ana Rojas"). */
  rowLabel: (row: T) => string;
  columns: readonly DataColumn<T>[];
  filters?: readonly DataFilter[];
  searchPlaceholder: string;
  /** Menu items of the actions of one row. */
  rowActions?: (row: T) => ReactNode;
  /** Actions on the selected rows; call `clear` when they are done. */
  bulkActions?: (ids: readonly string[], clear: () => void) => ReactNode;
  selectable?: boolean;
  /** Main actions of the list (for example "New user"). */
  toolbar?: ReactNode;
  empty: { title: string; description?: string; action?: ReactNode; icon?: LucideIcon };
  /** The list could not be loaded: shows the error state with "Try again". */
  error?: boolean;
  sizes?: readonly number[];
}

export const PRIORITY_CLASS: Record<ColumnPriority, string> = {
  1: "",
  2: "max-lg:hidden",
  3: "max-xl:hidden",
  4: "max-2xl:hidden",
};
