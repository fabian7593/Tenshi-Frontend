import type { TableSpec } from "@/lib/table";

export const AUDIT_TABLE: TableSpec = {
  sorts: ["created_date", "action", "entity", "actor_id"],
  filters: ["security", "entity", "action", "from", "to"],
  defaultSort: { sort: "created_date", order: "desc" },
};
