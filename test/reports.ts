import type { ReportCatalog, ReportQuery, ReportResult } from "../src/features/reports/rules";

/** What the tests of the reports share: a small catalog, a query and its answer. Test-only. */

const field = (
  name: string,
  label: string,
  type: ReportCatalog["datasets"][number]["fields"][number]["type"],
  sensitive = false,
) => ({
  name,
  label,
  type,
  choices:
    name === "role"
      ? [
          { value: "owner", label: "Owner" },
          { value: "member", label: "Member" },
        ]
      : null,
  sensitive,
});

export const catalog: ReportCatalog = {
  datasets: [
    {
      name: "members",
      label: "Team",
      description: "The people of the company.",
      reach: "all",
      date: "joined",
      fields: [
        field("person", "Person", "text"),
        field("role", "Role", "choice"),
        field("joined", "Joined", "date"),
        field("email", "Email", "text", true),
      ],
    },
    {
      name: "payments",
      label: "Payments",
      description: "What was paid.",
      reach: "all",
      date: "paid",
      fields: [field("amount", "Amount", "money"), field("paid", "Paid on", "date")],
    },
  ],
  ai: true,
  zone: "UTC",
  limits: { rows: 500, exportRows: 5000, widgets: 20 },
};

export const query = (over: Partial<ReportQuery> = {}): ReportQuery => ({
  dataset: "members",
  title: "",
  measures: ["count"],
  groups: [],
  columns: [],
  filters: [],
  period: "all",
  from: null,
  to: null,
  order: null,
  limit: null,
  chart: "auto",
  ...over,
});

/** The people by role: two bars. */
export const result = (over: Partial<ReportResult> = {}): ReportResult => ({
  query: query({ groups: ["role"] }),
  dataset: { name: "members", label: "Team" },
  reach: "all",
  chart: "bar",
  columns: [
    { key: "role", role: "group", type: "choice", label: "Role", operation: null, grain: null },
    {
      key: "count",
      role: "measure",
      type: "number",
      label: null,
      operation: "count",
      grain: null,
    },
  ],
  rows: [
    ["Member", 4],
    ["Owner", 1],
  ],
  previous: null,
  range: { from: null, to: null },
  zone: "UTC",
  truncated: false,
  ...over,
});
