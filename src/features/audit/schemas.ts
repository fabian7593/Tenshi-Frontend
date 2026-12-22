import type { TableSpec } from "@/lib/table";

/** `topic` of `GET /audit`: what the log can be narrowed to (nobody has to know the name of an event). */
export const AUDIT_TOPICS = [
  "access",
  "accounts",
  "roles",
  "companies",
  "money",
  "ai",
  "platform",
  "data",
] as const;

export const AUDIT_TABLE: TableSpec = {
  sorts: ["created_date"],
  filters: ["topic", "from", "to"],
  defaultSort: { sort: "created_date", order: "desc" },
};
