import { invalid, ok, refuse } from "./companies";
import type { FeatureMock } from "./feature-mocks";

/*
  Phase 4 (spec 130, d6): the imports of the mock, in four steps. `POST /__imports` turns them on (with the uploads and
  the queue of `/__uploads` and `/__jobs`, the "Import" button shows on the users of the platform). The importer, the
  preview and the end of the import are canned: a test changes them with the same call. Test-only.
*/

interface Column {
  field: string;
  header: string;
  aliases: string[];
  label: string;
  hint: string | null;
  required: boolean;
}

interface Problem {
  line: number;
  errors: string[];
}

/** What a test changes with `POST /__imports`. */
interface ImportsSetup {
  on?: boolean;
  /** The headers of the file the preview reads. */
  headers?: string[];
  goodRows?: number;
  problems?: Problem[];
  /** The whole import fails with this reason (in words of the backend). */
  failWith?: string | null;
}

const USERS_IMPORTER = {
  name: "users",
  label: "people",
  columns: [
    {
      field: "name",
      header: "name",
      aliases: ["full name"],
      label: "Name",
      hint: "The full name of the person.",
      required: true,
    },
    {
      field: "email",
      header: "email",
      aliases: ["e-mail", "mail"],
      label: "Email",
      hint: "Where the invitation goes.",
      required: true,
    },
    { field: "phone", header: "phone", aliases: [], label: "Phone", hint: null, required: false },
  ] satisfies Column[],
};

const DEFAULT_HEADERS = ["Name", "Mail", "Phone"];
const DEFAULT_PROBLEMS: Problem[] = [
  { line: 4, errors: ["The email is not valid."] },
  { line: 9, errors: ["The name is required."] },
  { line: 17, errors: ["This email is already in use."] },
];

interface ImportRow {
  id: number;
  owner: string;
  organizationId: string | null;
  status: "pending" | "running" | "completed" | "failed";
  asked: number;
}

/** The column of the file a field takes when nobody chose: its header or one of its other names. */
const matchOf = (column: Column, headers: string[]) =>
  headers.find((header) =>
    [column.header, ...column.aliases].includes(header.trim().toLowerCase()),
  ) ?? null;

export function createImportsMock(): FeatureMock {
  let on = false;
  let headers = DEFAULT_HEADERS;
  let goodRows = 120;
  let problems = DEFAULT_PROBLEMS;
  let failWith: string | null = null;
  let imports: ImportRow[] = [];

  const preview = (chosen: Record<string, string>) => {
    const columns = USERS_IMPORTER.columns.map((column) => {
      const picked = chosen[column.field];
      const header =
        Object.keys(chosen).length === 0
          ? matchOf(column, headers)
          : picked !== undefined && headers.includes(picked)
            ? picked
            : null;
      return { field: column.field, label: column.label, required: column.required, header };
    });
    return {
      headers,
      columns,
      missing: columns
        .filter((column) => column.required && column.header === null)
        .map((c) => c.field),
      rows_checked: goodRows + problems.length,
      complete: true,
      good_rows: goodRows,
      failed_rows: problems.length,
      problems,
    };
  };

  const progressOf = (row: ImportRow) => ({
    id: row.id,
    status: row.status,
    processed_rows: row.status === "completed" ? goodRows + problems.length : 40,
    imported_rows: row.status === "completed" ? goodRows : 0,
    failed_rows: row.status === "completed" ? problems.length : 0,
    error: row.status === "failed" ? failWith : null,
  });

  return {
    control: "imports",
    setup: (body) => {
      const setup = body as ImportsSetup;
      on = setup.on !== false;
      if (Array.isArray(setup.headers)) headers = setup.headers;
      if (typeof setup.goodRows === "number") goodRows = setup.goodRows;
      if (Array.isArray(setup.problems)) problems = setup.problems;
      if (setup.failWith !== undefined) failWith = setup.failWith;
      return { ok: true, imports };
    },
    reset: () => {
      on = false;
      headers = DEFAULT_HEADERS;
      goodRows = 120;
      problems = DEFAULT_PROBLEMS;
      failWith = null;
      imports = [];
    },
    // The imports are part of the uploads module: `/__uploads` turns it on
    modules: () => [],
    permissions: () => [],
    route: (call, context) => {
      if (!on) return null;
      const { method, path, body } = call;
      if (method === "GET" && path.startsWith("/imports/importers/"))
        return path === "/imports/importers/users" ? ok(USERS_IMPORTER) : refuse(404, "not_found");
      if (method === "POST" && (path === "/imports/preview" || path === "/imports")) {
        if (body.importer !== "users") return invalid("importer", "unknown");
        if (typeof body.upload_id !== "string" || body.upload_id === "")
          return invalid("upload_id", "required");
        const chosen = (body.columns ?? {}) as Record<string, string>;
        const answer = preview(chosen);
        if (path === "/imports/preview") return ok(answer);
        if (answer.missing.length > 0) return invalid("columns", "missing");
        const row: ImportRow = {
          id: 700 + imports.length + 1,
          owner: context.user.email,
          organizationId: context.organizationId,
          status: "running",
          asked: 0,
        };
        imports.push(row);
        return ok(progressOf(row));
      }
      const match = /^\/imports\/(\d+)(\/errors\.csv)?$/.exec(path);
      if (method !== "GET" || match === null) return null;
      // Only the person who started it, in the company where they started it
      const row = imports.find(
        (one) =>
          one.id === Number(match[1]) &&
          one.owner === context.user.email &&
          one.organizationId === context.organizationId,
      );
      if (row === undefined) return refuse(404, "not_found");
      if (match[2] === undefined) {
        // The second time the sheet asks, it ended
        row.asked += 1;
        if (row.asked >= 2 && row.status === "running")
          row.status = failWith === null ? "completed" : "failed";
        return ok(progressOf(row));
      }
      const lines = [
        "line,Name,Mail,Phone,errors",
        ...problems.map((problem) => `${String(problem.line)},,,,"${problem.errors.join("; ")}"`),
      ];
      return {
        status: 200,
        body: null,
        raw: {
          type: "text/csv; charset=utf-8",
          bytes: Buffer.from(`\uFEFF${lines.join("\r\n")}\r\n`, "utf8"),
          disposition: `attachment; filename="import-${String(row.id)}-errors.csv"`,
        },
      };
    },
  };
}
