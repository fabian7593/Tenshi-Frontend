import { LANGUAGES, type Language } from "../../src/lib/i18n/languages";
import { parseArgs } from "./args";
import {
  featureMessages,
  languagesToWrite,
  markUntranslated,
  type ReasonText,
} from "./generate-texts";
import {
  listOf,
  plain,
  relationsOf,
  areaOf,
  rowSchemaOf,
  tableOfPath,
  targetsOf,
  type FeatureTarget,
} from "./generate-tables";
import type { CliIo } from "./io";

/** What the screen is for (specs/050 "It asks before it writes"). */
export type FeatureKind = "read-only" | "detail" | "dashboard" | "crud" | "wizard";
export type Area = "app" | "org" | "platform";

export interface FeatureSpec {
  module: string;
  kind: FeatureKind;
  area: Area;
  /** The tag of the contract, when the feature is one table of a module that has several. */
  tag?: string;
  icon?: string;
  /** Operation ids ("GET /Notification/get_all") to include; empty means all that the kind allows. */
  operations?: string[];
  list?: { columns?: string[]; search?: string };
  /** Fields that get an info-tip even if the contract has no `description` yet; their texts are written by hand in `messages/*.json` (`help.<field>`, `examples.<field>`). */
  helpFields?: string[];
  /** Fields of `helpFields` that have no example text. */
  helpNoExample?: string[];
  /** Form fields whose options come from `GET /app/capabilities`: `{ "language": "capabilities:notifications.languages" }`. */
  fieldOptions?: Record<string, string>;
  /** A row field (`is_system`): when it is true the row cannot be deleted and shows a "System" badge. */
  protectedWhen?: string;
  /**
   * Hand-written buttons for the detail header: `component` is exported by `./components/<file>`, gets the id of the
   * row (`id`) and is shown only to who holds `permission` ("update" means the permission of the edit operation).
   */
  detailActions?: { component: string; file: string; permission: string }[];
  /** Texts of `data.reason` values of the backend (`invalid_type`), when the contract does not document them: English always, the other languages when you have them. */
  reasons?: Record<string, ReasonText>;
  /** Columns whose value is a code of the backend (`status`): the cell shows `values.<column>.<value>` of the messages. */
  valueLabels?: string[];
  /** The field that names the row a foreign key points to (`{ "service_id": "name" }`), when the generator picks another. */
  relationLabels?: Record<string, string>;
}

export interface PlannedFile {
  path: string;
  content: string;
  /** `*.generated.*` files are rewritten each time; the rest are written only when they do not exist. */
  overwrite: boolean;
  /** Only in a message file: its language and the keys whose text is still the English one. */
  texts?: { language: Language; untranslated: readonly string[] };
}

export interface SchemaProp {
  type?: unknown;
  format?: string;
  maxLength?: number;
  title?: string;
  description?: string;
  "x-label"?: string;
  example?: unknown;
  enum?: unknown[];
  readOnly?: boolean;
  /** The schema of the row this id points to (`BarberService`). */
  "x-relation"?: string;
  /** The list of the platform this field takes its options from (`PET_KIND`): the row keeps the code of one. */
  "x-list"?: string;
  /** A text that may take several lines. */
  "x-multiline"?: boolean;
}
export interface SchemaObject {
  /** What one row is called ("Credit pack") and several are ("Credit packs"), when the contract says it. */
  title?: string;
  "x-title-plural"?: string;
  /** Whose the rows are, when each company or each person has its own; without it they are of the whole application. */
  "x-rows"?: "organization" | "person" | "organization_person";
  properties?: Record<string, SchemaProp>;
  required?: string[];
}
interface BodySchema {
  $ref?: string;
  required?: string[];
  allOf?: { $ref?: string; required?: string[] }[];
}
interface OpenApiOperation {
  tags?: string[];
  "x-permission"?: string;
  "x-role-module"?: string;
  parameters?: { name: string; in?: string; schema?: { enum?: unknown[] } }[];
  requestBody?: { content?: Record<string, { schema?: BodySchema }> };
  responses?: Record<string, { content?: Record<string, { schema?: unknown }> }>;
}
export interface OpenApiDoc {
  paths: Record<string, Record<string, OpenApiOperation>>;
  components?: { schemas?: Record<string, SchemaObject> };
}

export interface FoundOperation {
  key: string;
  method: string;
  path: string;
  permission: string;
}

/** Roles of the backend development server (`tf roles` writes them to `.tenshi-frontend/roles.json`). */
export interface RolesFile {
  roles: { name: string; permissions: string[] }[];
}

/** Operations of the module (by tag), sorted so the plan is deterministic. */
export function operationsOf(doc: OpenApiDoc, module: string): FoundOperation[] {
  const found: FoundOperation[] = [];
  for (const [path, item] of Object.entries(doc.paths)) {
    for (const [method, op] of Object.entries(item)) {
      if (op.tags?.includes(module) !== true) continue;
      found.push({
        key: `${method.toUpperCase()} ${path}`,
        method: method.toUpperCase(),
        path,
        permission: op["x-permission"] ?? "",
      });
    }
  }
  return found.sort((a, b) => a.key.localeCompare(b.key));
}

/** Which roles hold each permission, and which chosen permissions a role lacks (the screen would be empty for it). */
export function roleReport(
  permissions: readonly string[],
  roles: RolesFile,
): { holders: Record<string, string[]>; lacking: Record<string, string[]> } {
  const holders: Record<string, string[]> = {};
  const lacking: Record<string, string[]> = {};
  for (const permission of permissions) {
    holders[permission] = roles.roles
      .filter((r) => r.permissions.includes(permission))
      .map((r) => r.name)
      .sort();
  }
  for (const role of roles.roles) {
    const missing = permissions.filter((p) => !role.permissions.includes(p));
    const some = permissions.length > missing.length;
    if (some && missing.length > 0) lacking[role.name] = missing;
  }
  return { holders, lacking };
}

const camel = (text: string): string =>
  text.replace(/[_-](\w)/g, (_, c: string) => c.toUpperCase());
const pascal = (text: string): string => {
  const c = camel(text);
  return c.charAt(0).toUpperCase() + c.slice(1);
};
/** What a form calls its own things, and the words of JavaScript: a field with one of these names gets another variable. */
const TAKEN = new Set(
  (
    "action capOptions codes control errors lists message pending reasons related row shown state t top value wrong zone " +
    "await break case catch class const continue debugger default delete do else enum export extends false finally for " +
    "function if implements import in instanceof interface let new null package private protected public return static " +
    "super switch this throw true try typeof var void while with yield"
  ).split(" "),
);
/** The variable of a form that holds the value of a field: `next_visit` is `nextVisit`, and `state` is `stateValue`. */
const heldIn = (field: string): string =>
  TAKEN.has(camel(field)) ? `${camel(field)}Value` : camel(field);
/** "IN_PROGRESS", "in_progress" and "in-progress" are "In progress". */
const valueWords = (value: string): string =>
  words((/[a-z]/.test(value) ? value : value.toLowerCase()).replace(/-/g, "_"));
const words = (text: string): string => {
  const spaced = text.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

/** The body schema of an operation (plain `$ref` or `allOf` with extra required fields) and what it requires. */
function bodyOf(op: OpenApiOperation): { name: string; required: string[] } | null {
  const schema = op.requestBody?.content?.["application/json"]?.schema;
  if (schema === undefined) return null;
  const parts = [schema, ...(schema.allOf ?? [])];
  const ref = parts.map((p) => p.$ref).find((r) => r !== undefined);
  if (ref === undefined) return null;
  return {
    name: ref.split("/").pop() ?? "",
    required: parts.flatMap((p) => p.required ?? []),
  };
}

/**
 * English label of a field: `x-label`, then `title`, then a short `description` of the contract, then the humanized name.
 * The other languages start with it too, marked as untranslated (see docs/en/generator.md).
 */
function labelOf(name: string, prop: SchemaProp | undefined): string {
  const fromContract = [prop?.["x-label"], prop?.title, prop?.description].find(
    (text) => text !== undefined && text.trim() !== "" && text.length <= 60,
  );
  return fromContract === undefined ? words(name) : fromContract.trim();
}

/**
 * What the rows are called in English: the plural title of the contract ("Credit packs"), then its title, then the
 * technical name of the module.
 */
function titleOf(module: string, row: SchemaObject | undefined): string {
  const fromContract = [row?.["x-title-plural"], row?.title].find(
    (text) => text !== undefined && text.trim() !== "",
  );
  return fromContract?.trim() ?? pascal(module);
}

type FormKind =
  "text" | "textarea" | "number" | "switch" | "select" | "date" | "datetime" | "relation" | "list";
interface FormField {
  name: string;
  kind: FormKind;
  required: boolean;
  nullable: boolean;
  max?: number;
  /** `type` of the one-line input (`url`, `email`). */
  inputType?: "url" | "email" | "tel";
  /** Values of a contract `enum` (a select). */
  options?: string[];
  /** Path in `GET /app/capabilities` that gives the options (`notifications.languages`). */
  optionsFrom?: string;
  /** The form sends a number: a number field, or the id of a row whose ids are numbers. */
  numeric?: boolean;
  /** A number that may have decimals (a price). */
  decimal?: boolean;
}

/** A list of languages (`notifications.languages`): a person reads "Español", not "es". */
const offersLanguages = (field: FormField): boolean =>
  field.optionsFrom !== undefined && /(^|\.)languages$/.test(field.optionsFrom);

/**
 * One line, unless the contract says it takes several or allows more than 255 characters; `*_url` is a URL,
 * `email`/`*_email` an address, and a date is chosen in a calendar.
 */
export function stringControl(
  name: string,
  prop: SchemaProp,
): {
  kind: "text" | "textarea" | "select" | "date" | "datetime";
  inputType?: "url" | "email" | "tel";
  options?: string[];
} {
  const options = (prop.enum ?? []).filter((v): v is string => typeof v === "string");
  if (options.length > 0) return { kind: "select", options };
  if (prop.format === "date-time") return { kind: "datetime" };
  if (prop.format === "date") return { kind: "date" };
  if (name === "url" || name.endsWith("_url")) return { kind: "text", inputType: "url" };
  if (name === "email" || name.endsWith("_email")) return { kind: "text", inputType: "email" };
  if (
    prop.format === "tel" ||
    /^(phone|telefono|tel|mobile)$|_(phone|telefono|tel|mobile)$/.test(name)
  )
    return { kind: "text", inputType: "tel" };
  if (prop["x-multiline"] === true || (prop.maxLength ?? 0) > 255) return { kind: "textarea" };
  return { kind: "text" };
}
const NOT_IN_FORM = /^(id|is_deleted|created_date|updated_date|created_at|updated_at)$/;
/** Whose the row is: ids that say nothing to a person, unless the contract says which table they point to. */
const OWNER_ID = /^(user_id|tenant_id|organization_id)$/;
/** The operations of many rows at once: no screen of the generator uses them. */
const MANY_ROWS = /_multiple(_by_ids)?$/;

/** The words of every list of the backend: a field called like one (`size`) cannot be a filter. */
const LIST_WORDS = new Set(["page", "size", "sort", "order", "q", "id", "hide"]);

/** Zod rule of one form field. Messages are field codes of `auth.fields` (`required`, `tooLong`). */
function formZod(f: FormField): string {
  const max = f.max === undefined ? "" : `.max(${String(f.max)}, "tooLong")`;
  if (f.kind === "switch") return f.required ? "z.boolean()" : "z.boolean().nullish()";
  if (f.numeric === true)
    return f.required
      ? 'z.number({ error: "required" })'
      : 'z.number({ error: "required" }).nullish()';
  return f.required ? `z.string().trim().min(1, "required")${max}` : `z.string()${max}.nullish()`;
}

function scalar(prop: SchemaProp): "string" | "number" | "boolean" | "unknown" {
  const types = Array.isArray(prop.type) ? (prop.type as string[]) : [String(prop.type)];
  const main = types.find((t) => t !== "null") ?? "string";
  if (main === "integer" || main === "number") return "number";
  if (main === "boolean") return "boolean";
  if (main === "string") return "string";
  return "unknown";
}

/**
 * A boolean as the backend sends it. MySQL and MariaDB keep booleans in TINYINT columns and many entities
 * answer them as 0 / 1 even when the contract says boolean: the row accepts both and always gives a boolean.
 */
const WIRE_BOOLEAN = "z.union([z.boolean(), z.literal(0), z.literal(1)]).transform(Boolean)";

/** Zod type of one property. `fromBackend` = a row the backend answers (lenient with 0 / 1 booleans). */
function zodFor(prop: SchemaProp, required: boolean, fromBackend = false): string {
  const types = Array.isArray(prop.type) ? (prop.type as string[]) : [String(prop.type)];
  const nullable = types.includes("null");
  const base = {
    string: "z.string()",
    number: "z.number()",
    boolean: fromBackend ? WIRE_BOOLEAN : "z.boolean()",
    unknown: "z.unknown()",
  }[scalar(prop)];
  // `z.unknown()` already takes a null, but the key has to be there: a field the contract does not require may be missing
  if (scalar(prop) === "unknown") return required ? base : `${base}.optional()`;
  if (!required || nullable) return `${base}.nullish()`;
  return base;
}

/** A value that the zod type accepts, for the generated test. */
function sampleFor(prop: SchemaProp): string | null {
  const kind = scalar(prop);
  if (kind === "unknown") return null;
  if (kind === "number") return "1";
  if (kind === "boolean") return "true";
  return prop.format === "date-time" ? '"2026-01-01T00:00:00Z"' : '"sample"';
}

const L = (...lines: string[]): string => lines.join("\n");
const q = (text: string): string => JSON.stringify(text);

const HEADER =
  "// Generated by `npm run tf -- generate feature`. Do not edit: change the spec file and generate again.\n";

/** Pure plan: the same contract, spec and languages always give the same files. */
export function planFeature(
  doc: OpenApiDoc,
  spec: FeatureSpec,
  languages: readonly Language[] = LANGUAGES,
): PlannedFile[] {
  const ops = operationsOf(doc, spec.tag ?? spec.module);
  const writes = spec.kind === "crud" || spec.kind === "wizard";
  const picked = ops.filter(
    (op) =>
      (spec.operations === undefined ||
        spec.operations.length === 0 ||
        spec.operations.includes(op.key)) &&
      (writes || op.method === "GET") &&
      (spec.operations?.includes(op.key) === true || !MANY_ROWS.test(op.path)),
  );
  // A module (tag) can hold several tables (/Notification/*, /usernotification/*): one screen is one table.
  const lists = picked.filter((op) => op.method === "GET" && op.path.endsWith("get_all"));
  const list = lists.find((op) => plain(tableOfPath(op.path)) === plain(spec.module)) ?? lists[0];
  if (list === undefined)
    throw new Error(`The module "${spec.module}" has no list operation (GET .../get_all).`);
  const chosen = picked.filter(
    (op) => plain(tableOfPath(op.path)) === plain(tableOfPath(list.path)),
  );
  const listOp = doc.paths[list.path]?.get;
  const schemaName = rowSchemaOf(listOp);
  const row = schemaName === null ? undefined : doc.components?.schemas?.[schemaName];
  const props = row?.properties ?? {};
  if (Object.keys(props).length === 0)
    throw new Error(
      `The list response of ${list.key} has no typed rows in the contract (data is untyped): the backend must declare the row schema before the screen can be generated.`,
    );
  const fields = Object.keys(props).sort((a, b) => a.localeCompare(b));
  const relations = relationsOf(doc, props, spec.relationLabels);
  const isRelation = (f: string): boolean => relations[f] !== undefined;
  const ownerOnly = (f: string): boolean => OWNER_ID.test(f) && !isRelation(f);
  const columns =
    spec.list?.columns ??
    Object.keys(props)
      .filter(
        (f) =>
          f !== "id" &&
          !f.startsWith("is_") &&
          !ownerOnly(f) &&
          // Empty until somebody changes the row: the detail says it
          !/^updated_(date|at)$/.test(f) &&
          // A text of several lines is for the detail: it does not fit in a row
          props[f]?.["x-multiline"] !== true &&
          scalar(props[f] ?? {}) !== "unknown",
      )
      .slice(0, 5);
  const M = camel(spec.module);
  const P = pascal(spec.module);
  const U = spec.module.toUpperCase().replace(/-/g, "_");
  const dir = `src/features/${spec.module}`;
  const base = `/${spec.area}/${spec.module}`;
  const requires = [...new Set(chosen.map((o) => o.permission).filter((p) => p !== ""))];
  const listPermission = list.permission === "" ? requires : [list.permission];
  const idField = fields.includes("id") ? "id" : (columns[0] ?? "id");
  const wire = fields
    .map((f) => `  ${f}: ${zodFor(props[f] ?? {}, row?.required?.includes(f) ?? false, true)},`)
    .join("\n");
  const sample = fields
    .map((f) => [f, sampleFor(props[f] ?? {})] as const)
    .filter(([, v]) => v !== null)
    .map(([f, v]) => `  ${f}: ${String(v)},`)
    .join("\n");

  // Write operations (crud / wizard): input schemas, DAL calls and Server Actions with the permission check.
  const mutations = chosen.filter((o) => o.method !== "GET" && o.permission !== "");
  const mutationName = (o: FoundOperation): string => {
    const last = o.path.split("/").filter(Boolean).pop() ?? o.method.toLowerCase();
    return camel(last.replace(/\{.*\}/, "")) || o.method.toLowerCase();
  };
  const inputSchemas: string[] = [];
  const dalFns: string[] = [];
  const actionFns: string[] = [];
  /** One write operation, with what the forms and the dialogs need. */
  interface Mutation {
    op: FoundOperation;
    name: string;
    hasBody: boolean;
    hasId: boolean;
    inputName: string;
    fields: FormField[];
  }
  const planned: Mutation[] = [];
  /** Properties of the row and of the inputs, for labels. */
  const fieldProps: Record<string, SchemaProp> = { ...props };
  /** Its options are a list the platform edits: a person reads the name, never the code the row keeps. */
  const isList = (f: string): boolean => listOf(fieldProps[f]) !== null;
  for (const o of mutations) {
    const name = mutationName(o);
    const opDef = doc.paths[o.path]?.[o.method.toLowerCase()];
    const body = opDef === undefined ? null : bodyOf(opDef);
    const input = body === null ? undefined : doc.components?.schemas?.[body.name];
    const hasBody = input?.properties !== undefined;
    const hasId =
      opDef?.parameters === undefined
        ? !hasBody
        : opDef.parameters.some((p) => p.name === "id" && p.in !== "path");
    const inputName = `${M}${pascal(name)}Input`;
    const fields: FormField[] = [];
    if (hasBody) {
      const inputProps = input.properties ?? {};
      const required = new Set([...(input.required ?? []), ...(body?.required ?? [])]);
      const lines = Object.keys(inputProps)
        .sort((a, b) => a.localeCompare(b))
        .filter((f) => inputProps[f]?.readOnly !== true)
        .map((f) => {
          const prop = inputProps[f] ?? {};
          fieldProps[f] = { ...prop, ...fieldProps[f] };
          const kind = scalar(prop);
          if (NOT_IN_FORM.test(f) || kind === "unknown")
            return `  ${f}: ${zodFor(prop, required.has(f))},`;
          const types = Array.isArray(prop.type) ? (prop.type as string[]) : [String(prop.type)];
          const control = kind === "string" ? stringControl(f, prop) : null;
          const optionsFrom = spec.fieldOptions?.[f]?.replace(/^capabilities:/, "");
          const field: FormField = {
            name: f,
            kind: isRelation(f)
              ? "relation"
              : kind === "string" && isList(f)
                ? "list"
                : optionsFrom !== undefined && kind === "string"
                  ? "select"
                  : (control?.kind ?? (kind === "number" ? "number" : "switch")),
            ...(kind === "number" ? { numeric: true } : {}),
            ...(types.includes("number") ? { decimal: true } : {}),
            ...(optionsFrom === undefined || kind !== "string" ? {} : { optionsFrom }),
            required: required.has(f) && !types.includes("null"),
            nullable: types.includes("null"),
            ...(prop.maxLength === undefined ? {} : { max: prop.maxLength }),
            ...(control?.inputType === undefined ? {} : { inputType: control.inputType }),
            ...(control?.options === undefined ? {} : { options: control.options }),
          };
          fields.push(field);
          return `  ${f}: ${formZod(field)},`;
        });
      // Form order: required first, then the order of the contract (not alphabetical).
      const contractOrder = Object.keys(inputProps);
      fields.sort(
        (a, b) =>
          Number(b.required) - Number(a.required) ||
          contractOrder.indexOf(a.name) - contractOrder.indexOf(b.name),
      );
      inputSchemas.push(
        `export const ${inputName} = z.object({\n${lines.join("\n")}\n});\nexport type ${P}${pascal(name)}Input = z.infer<typeof ${inputName}>;`,
      );
    }
    planned.push({ op: o, name, hasBody, hasId, inputName, fields });
    const arg = [
      "session: SessionData",
      ...(hasId ? ["id: string"] : []),
      ...(hasBody ? [`body: ${P}${pascal(name)}Input`] : []),
    ].join(",\n  ");
    const request = [...(hasId ? ["query: { id }"] : []), ...(hasBody ? ["body"] : [])].join(
      ",\n    ",
    );
    dalFns.push(
      `/** \`${o.key}\`. */\nexport async function ${name}${P}(\n  ${arg},\n): Promise<Result<unknown, ApiError>> {\n  return tenshi().request({\n    method: ${JSON.stringify(o.method)},\n    path: ${JSON.stringify(o.path)},\n    accessToken: session.at,\n    ${request === "" ? "" : `${request},\n    `}schema: envelope(z.unknown()),\n  });\n}`,
    );
    const params = [...(hasId ? ["id: string"] : []), ...(hasBody ? ["input: unknown"] : [])];
    const checks = [
      `  const access = await requireContext();`,
      `  if (!can(access.context, ${JSON.stringify(o.permission)})) return { error: "forbidden" };`,
      ...(hasId ? [`  if (!ID_PATTERN.test(id)) return { error: "invalid" };`] : []),
      ...(hasBody
        ? [
            `  const parsed = ${inputName}.safeParse(input);`,
            `  if (!parsed.success) return { error: "invalid", fields: fieldErrorsOf(parsed.error) };`,
          ]
        : []),
    ];
    const call = [
      "access.session",
      ...(hasId ? ["id"] : []),
      ...(hasBody ? ["parsed.data"] : []),
    ].join(", ");
    actionFns.push(
      `/** \`${o.key}\`: needs \`${o.permission}\`. */\nexport async function ${name}${P}Action(${params.join(", ")}): Promise<GeneratedState> {\n${checks.join("\n")}\n  const result = await ${name}${P}(${call});\n  if (!result.ok) return failureOf(result.error);\n  revalidatePath(${JSON.stringify(base)});\n  return { ok: true };\n}`,
    );
  }
  const createM = planned.find((m) => m.op.method === "POST" && m.hasBody && !m.hasId);
  const editM = planned.find(
    (m) => (m.op.method === "PUT" || m.op.method === "PATCH") && m.hasBody && m.hasId,
  );
  const deleteM = planned.find((m) => m.op.method === "DELETE" && m.hasId);
  const getOp = chosen.find(
    (o) => o.method === "GET" && o.path.endsWith("/get") && o.permission !== "",
  );
  const detailOn = getOp !== undefined && (spec.kind === "crud" || spec.kind === "detail");
  const canCreate = createM !== undefined && createM.fields.length > 0;
  const canEdit = editM !== undefined && editM.fields.length > 0 && detailOn;
  const canDelete = deleteM !== undefined;
  const hasPages = detailOn || canCreate;
  const guard = spec.protectedWhen;
  if (guard !== undefined && props[guard] === undefined)
    throw new Error(`protectedWhen "${guard}" is not a field of the ${spec.module} row.`);
  /** Fields of the form whose options are read from the backend capabilities. */
  const capFields = [createM, editM]
    .flatMap((m) => m?.fields ?? [])
    .filter((f) => f.optionsFrom !== undefined)
    .filter((f, i, all) => all.findIndex((o) => o.name === f.name) === i);
  const capOptionsExpr = `{ ${capFields.map((f) => `${f.name}: capabilityList(await loadCapabilities(), ${JSON.stringify(f.optionsFrom)})`).join(", ")} }`;
  const formFieldsOf = (kind: FormKind): FormField[] =>
    [createM, editM].flatMap((m) => m?.fields ?? []).filter((f) => f.kind === kind);
  const relatedForm = (canCreate || canEdit) && formFieldsOf("relation").length > 0;
  const listForm = (canCreate || canEdit) && formFieldsOf("list").length > 0;
  if (detailOn)
    dalFns.unshift(
      `/** \`${getOp.key}\`: one row by id. */\nexport async function get${P}(\n  session: SessionData,\n  id: string,\n): Promise<Result<${P}Row, ApiError>> {\n  const result = await tenshi().request({\n    path: ${JSON.stringify(getOp.path)},\n    accessToken: session.at,\n    query: { id },\n    schema: envelope(${M}Wire),\n  });\n  if (!result.ok) return result;\n  return { ok: true, value: result.value.data };\n}`,
    );

  /** "Service", not "Service id": a person sees its name. */
  const labelFor = (f: string, p: SchemaProp | undefined): string =>
    labelOf(isRelation(f) ? f.replace(/_id$/, "") : isList(f) ? f.replace(/_code$/, "") : f, p);
  /** The values of each `enum` in words ("in_progress" is "In progress"): nobody reads a code of the backend. */
  const valueTexts: Record<string, Record<string, string>> = {};
  for (const [f, p] of Object.entries(fieldProps)) {
    if (isList(f)) continue;
    const values = (p.enum ?? []).filter(
      (v): v is string => typeof v === "string" && /^[\w-]+$/.test(v),
    );
    if (values.length > 0)
      valueTexts[f] = Object.fromEntries(values.map((v) => [v, valueWords(v)]));
  }
  const hasValues = (f: string): boolean => valueTexts[f] !== undefined;
  /** The text of a value of the backend in the language of the person; one that is new there shows as it is. */
  const VALUE_TEXT = L(
    "  const valueText = (field: string, value: string | null | undefined): string => {",
    '    if (value === null || value === undefined || value === "") return "";',
    "    const key = `values.${field}.${value}`;",
    "    return t.has(key as never) ? t(key as never) : value;",
    "  };",
  );

  /** Info-tip texts: `description` is the help (unless it already is the label) and `example` its example (never a marker like "<code>"). */
  const helpTexts: Record<string, { help: string; example?: string }> = {};
  for (const f of Object.keys(fieldProps).sort((a, b) => a.localeCompare(b))) {
    const p = fieldProps[f];
    if (p === undefined || scalar(p) === "unknown") continue;
    const description = p.description?.trim() ?? "";
    if (spec.helpFields?.includes(f) === true) {
      // Texts written by hand: the generator only wires them (placeholder text if the message file is new).
      helpTexts[f] = {
        help: description === "" ? labelOf(f, p) : description,
        ...(spec.helpNoExample?.includes(f) === true ? {} : { example: "" }),
      };
      continue;
    }
    if (description === "" || description === labelOf(f, p)) continue;
    const ex = p.example;
    const exampleText =
      (typeof ex === "string" || typeof ex === "number") && !/^<.*>$/.test(String(ex))
        ? String(ex)
        : undefined;
    helpTexts[f] = {
      help: description,
      ...(exampleText === undefined ? {} : { example: exampleText }),
    };
  }
  /** Props that put the info-tip next to a label (empty when the field has no help). */
  const helpProps = (f: string): string => {
    const h = helpTexts[f];
    if (h === undefined) return "";
    return ` help={t("help.${f}")}${h.example === undefined ? "" : ` example={t("examples.${f}")}`} helpLabel={t("helpMore", { field: t("fields.${f}") })} exampleLabel={t("exampleWord")}`;
  };

  /** The fields a list filters by: the ones with options, when the backend says it takes them. */
  const filterFields = Object.keys(props).filter(
    (f) =>
      (isList(f) || hasValues(f)) &&
      !LIST_WORDS.has(f) &&
      listOp?.parameters?.some((p) => p.name === f && p.in !== "path") === true,
  );
  const contractTexts = {
    module: spec.module,
    area: spec.area,
    ...(Object.keys(valueTexts).length === 0 ? {} : { values: valueTexts }),
    title: titleOf(spec.module, row),
    columns: Object.fromEntries(
      [...new Set([...columns, ...filterFields])].map((c) => [c, labelFor(c, props[c])]),
    ),
    ...(hasPages
      ? {
          pages: {
            fields: Object.fromEntries(
              Object.keys(fieldProps)
                .sort((a, b) => a.localeCompare(b))
                .filter((f) => scalar(fieldProps[f] ?? {}) !== "unknown")
                .filter((f) => !ownerOnly(f))
                .map((f) => [f, labelFor(f, fieldProps[f])]),
            ),
            help: Object.fromEntries(Object.entries(helpTexts).map(([f, h]) => [f, h.help])),
            examples: Object.fromEntries(
              Object.entries(helpTexts).flatMap(([f, h]) =>
                h.example === undefined || h.example === "" ? [] : [[f, h.example]],
              ),
            ),
            reasons: spec.reasons ?? {},
            protectedBadge: spec.protectedWhen !== undefined,
          },
        }
      : {}),
  };

  // The backend says which columns a list sorts by (`sort` enum); the others get no sort button
  const sortEnum = listOp?.parameters?.find((p) => p.name === "sort")?.schema?.enum;
  const sortable = (c: string): boolean =>
    // The rows would go in the order of the ids or the codes, not of the names the column shows
    !isRelation(c) &&
    !isList(c) &&
    (sortEnum === undefined || sortEnum.length === 0 || sortEnum.includes(c));
  const sortKeyLine = (c: string): string => (sortable(c) ? `\n      sortKey: "${c}",` : "");
  /** A day has no hour: it is the same one in every time zone. */
  const dayCell = (c: string): string =>
    `row.${c} === null || row.${c} === undefined ? "" : format.dateTime(new Date(row.${c}), { dateStyle: "medium", timeZone: "UTC" })`;
  const isDate = (f: string): boolean => ["date", "date-time"].includes(props[f]?.format ?? "");
  const cell = (c: string): string => {
    const kind = scalar(props[c] ?? {});
    if (spec.valueLabels?.includes(c) === true)
      return `row.${c} === null || row.${c} === undefined || row.${c} === "" ? t("values.none") : t(\`values.${c}.\${row.${c}}\`)`;
    if (isRelation(c)) return `names.${c}?.[String(row.${c})] ?? ""`;
    if (isList(c)) return `nameIn(lists.${c}, row.${c})`;
    if (hasValues(c)) return `valueText("${c}", row.${c})`;
    if (kind === "boolean")
      return `row.${c} === true ? t("yes") : row.${c} === false ? t("no") : ""`;
    if (props[c]?.format === "date") return dayCell(c);
    if ((props[c]?.format ?? "") === "date-time")
      return `row.${c} === null || row.${c} === undefined ? "" : format.dateTime(new Date(row.${c}), { dateStyle: "medium", timeStyle: "short" })`;
    return kind === "unknown" ? `String(row.${c} ?? "")` : `row.${c} ?? ""`;
  };
  /** The same with a line for what is empty, so a gap does not look like something that did not load. A 0 is a value. */
  const cellOrLine = (c: string): string =>
    cell(c) === `row.${c} ?? ""` && scalar(props[c] ?? {}) === "number"
      ? `row.${c} ?? "—"`
      : `(${cell(c)}) || "—"`;
  /** How the menu of a row names it to a screen reader: by its first column, when that is a text. */
  const firstColumn = columns[0] ?? idField;
  const rowName =
    scalar(props[firstColumn] ?? {}) === "string" && props[firstColumn]?.format === undefined
      ? `${cell(firstColumn)} || String(row.${idField})`.replace(
          /^(row\.\w+) \?\? ""/,
          '($1 ?? "")',
        )
      : `String(row.${idField})`;
  const tableColumns = columns
    .map((c, index) =>
      index === 0
        ? `    {\n      id: "${c}",\n      header: t("columns.${c}"),${sortKeyLine(c)}\n      fixed: true,\n      card: "title",\n      cell: (row) => ${
            spec.protectedWhen === undefined
              ? cell(c)
              : `(\n        <>\n          {${cell(c)}}\n          {row.${spec.protectedWhen} === true ? (\n            <Badge tone="accent" className="ms-2">\n              {t("protected")}\n            </Badge>\n          ) : null}\n        </>\n      )`
          },\n    },`
        : `    {\n      id: "${c}",\n      header: t("columns.${c}"),${sortKeyLine(c)}\n      priority: ${[1, 2, 2, 3, 3][index] ?? 4},\n      cell: (row) => ${cellOrLine(c)},\n    },`,
    )
    .join("\n");
  const needsFormat = columns.some(isDate);
  const namesInList = columns.some(isRelation);
  const valuesInList =
    filterFields.some(hasValues) ||
    columns.some((c) => hasValues(c) && spec.valueLabels?.includes(c) !== true);
  const listsInList = columns.some(isList) || filterFields.some(isList);
  /** The filters of the table. A list whose options cannot be read has nothing to filter by, so it is not drawn. */
  const tableFilters =
    filterFields.length === 0
      ? ""
      : `${L(
          "  const filters: DataFilter[] = [",
          ...filterFields.map((f) =>
            isList(f)
              ? `    { id: "${f}", label: t("columns.${f}"), options: filterOptions(lists.${f}, state.filters.${f}) },`
              : `    { id: "${f}", label: t("columns.${f}"), options: ${JSON.stringify(Object.keys(valueTexts[f] ?? {}))}.map((value) => ({ value, label: valueText("${f}", value) })) },`,
          ),
          filterFields.some(isList) ? "  ].filter((filter) => filter.options.length > 0);" : "  ];",
        )}\n`;

  // Forms, detail page and delete confirmation (crud / detail). Every piece is hidden when the user lacks its permission.
  const canKeys = [canCreate ? "create" : null, canEdit ? "update" : null].filter(
    (k): k is string => k !== null,
  );
  const tableCanType = `{ ${canKeys.map((k) => `${k}: boolean`).join("; ")} }`;
  const tableExtras = L(
    canCreate
      ? L(
          "      toolbar={",
          "        can.create ? (",
          '          <Button asChild variant="primary">',
          `            <Link href="${base}/new">`,
          '              <Plus aria-hidden="true" />',
          '              {t("new")}',
          "            </Link>",
          "          </Button>",
          "        ) : undefined",
          "      }",
        )
      : "",
    detailOn
      ? L(
          "      rowActions={(row) => (",
          "        <>",
          "          <DropdownMenuItem asChild>",
          `            <Link href={\`${base}/\${row.${idField}}\`}>{t("actions.open")}</Link>`,
          "          </DropdownMenuItem>",
          canEdit
            ? L(
                "          {can.update ? (",
                "            <DropdownMenuItem asChild>",
                `              <Link href={\`${base}/\${row.${idField}}/edit\`}>{t("actions.edit")}</Link>`,
                "            </DropdownMenuItem>",
                "          ) : null}",
              )
            : "",
          "        </>",
          "      )}",
        )
      : "",
  )
    .split("\n")
    .filter((line) => line !== "")
    .join("\n");
  const listCan = `{ ${canKeys
    .map(
      (k) =>
        `${k}: can(access.context, ${q((k === "create" ? createM?.op.permission : editM?.op.permission) ?? "")})`,
    )
    .join(", ")} }`;

  const formMutations = [...(canCreate ? [createM] : []), ...(canEdit ? [editM] : [])];
  const formFields = (m: Mutation | undefined): FormField[] => m?.fields ?? [];
  const submitFields = formFields(canCreate ? createM : editM);
  const sampleValue = (f: FormField): string =>
    f.numeric === true ? "1" : f.kind === "switch" ? "true" : q("sample");
  const crudTests = L(
    ...formMutations.map((m) => {
      const required = m.fields.filter((f) => f.required);
      return L(
        "",
        `  it("${m.name}: accepts a filled form and refuses a missing required field", () => {`,
        `    const input = {\n${m.fields.map((f) => `      ${f.name}: ${sampleValue(f)},`).join("\n")}\n    };`,
        `    expect(${m.inputName}.safeParse(input).success).toBe(true);`,
        required.length === 0
          ? `    expect(${m.inputName}.safeParse({ ...input, ${m.fields[0]?.name ?? "x"}: undefined }).success).toBe(true);`
          : `    expect(${m.inputName}.safeParse({ ...input, ${required[0]?.name ?? "x"}: "" }).success).toBe(false);`,
        "  });",
      );
    }),
  );
  const crudTestImports = formMutations.map((m) => m.inputName).join(", ");
  // A field of the create form that the edit operation does not accept shows as read-only text when editing.
  const readOnlyNames = new Set(
    canCreate && canEdit
      ? createM.fields
          .filter((f) => !editM.fields.some((e) => e.name === f.name))
          .map((f) => f.name)
      : [],
  );
  const readOnlyField = (f: FormField, create: string): string => {
    const raw = `row.${f.name}`;
    const shown =
      f.kind === "relation"
        ? `related.${f.name}?.find((option) => option.value === String(${raw}))?.label ?? ""`
        : f.kind === "list"
          ? `nameIn(lists.${f.name}, ${raw})`
          : f.kind === "datetime"
            ? `localTimeIn(${raw}, zone).replace("T", " ")`
            : f.kind === "select" && hasValues(f.name)
              ? `valueText(${q(f.name)}, ${raw})`
              : f.kind === "switch"
                ? `${raw} === true ? t("yes") : ${raw} === false ? t("no") : ""`
                : scalar(fieldProps[f.name] ?? {}) === "string"
                  ? `${raw} ?? ""`
                  : `String(${raw} ?? "")`;
    return L(
      "          {row === undefined ? (",
      create,
      "          ) : (",
      '            <div className="flex flex-col gap-2">',
      `              <span className="text-sm font-semibold">{t("fields.${f.name}")}</span>`,
      '              <p className="break-words text-[15px]">{(' + shown + ') || "—"}</p>',
      "            </div>",
      "          )}",
    );
  };
  const formBodyOf = (f: FormField): string => {
    {
      const label = `t("fields.${f.name}")`;
      // A required field says so in its label (the * and aria-required), before anyone tries to save.
      const err = `fieldError("${f.name}")}${f.required ? " required" : ""}`;
      const dflt = `row?.${f.name} ?? ""`;
      if (f.kind === "switch")
        return L(
          `          <input type="hidden" name="${f.name}" value="on" disabled={!${heldIn(f.name)}} />`,
          `          <div className="flex items-center justify-between gap-4">`,
          `            <span className="text-sm font-semibold">{${label}}</span>`,
          `            <Switch label={${label}} checked={${heldIn(f.name)}} onCheckedChange={set${pascal(f.name)}} />`,
          `          </div>`,
        );
      if (f.kind === "select" && f.optionsFrom !== undefined)
        return L(
          `          <Field label={${label}} error={${err}${helpProps(f.name)}>`,
          `            {(control) => (`,
          `              <>`,
          `                <input type="hidden" name="${f.name}" value={${heldIn(f.name)} === NONE ? "" : ${heldIn(f.name)}} />`,
          `                <Select id={control.id} label={${label}} value={${heldIn(f.name)}} onValueChange={set${pascal(f.name)}} options={optionsOf(capOptions.${f.name} ?? [], row?.${f.name}, ${f.required ? "false" : "true"}${offersLanguages(f) ? ", languageName" : ""})} />`,
          `              </>`,
          `            )}`,
          `          </Field>`,
        );
      if (f.kind === "select")
        return L(
          `          <Field label={${label}} error={${err}${helpProps(f.name)}>`,
          `            {(control) => (`,
          `              <Select id={control.id} label={${label}} name="${f.name}" value={${heldIn(f.name)}} onValueChange={set${pascal(f.name)}} options={${JSON.stringify(f.options ?? [])}.map((value) => ({ value, label: valueText("${f.name}", value) }))} />`,
          `            )}`,
          `          </Field>`,
        );
      if (f.kind === "relation")
        return L(
          `          <Field label={${label}} error={${err}${helpProps(f.name)}>`,
          `            {(control) => (`,
          `              <RelatedSelect {...control} name="${f.name}" label={${label}} value={${heldIn(f.name)}} onValueChange={set${pascal(f.name)}} options={related.${f.name} ?? []} search={(text) => search${P}RelatedAction("${f.name}", text)}${f.required ? "" : " optional"} />`,
          `            )}`,
          `          </Field>`,
        );
      if (f.kind === "list")
        return L(
          `          <Field label={${label}} error={${err}${helpProps(f.name)}>`,
          `            {(control) => (`,
          `              <ListSelect {...control} name="${f.name}" label={${label}} value={${heldIn(f.name)}} onValueChange={set${pascal(f.name)}} list={lists.${f.name}}${f.required ? "" : " optional"} />`,
          `            )}`,
          `          </Field>`,
        );
      if (f.kind === "datetime")
        return L(
          `          <Field label={${label}} error={${err}${helpProps(f.name)}>`,
          `            {(control) => (`,
          `              <>`,
          `                <input type="hidden" name="${f.name}" value={instantIn(${heldIn(f.name)}, zone)} />`,
          `                <DatePicker {...control} kind="datetime-local" value={${heldIn(f.name)}} onValueChange={set${pascal(f.name)}} />`,
          `              </>`,
          `            )}`,
          `          </Field>`,
        );
      if (f.kind === "date")
        return L(
          `          <Field label={${label}} error={${err}${helpProps(f.name)}>`,
          `            {(control) => <DatePicker {...control} name="${f.name}" value={${heldIn(f.name)}} onValueChange={set${pascal(f.name)}} />}`,
          `          </Field>`,
        );
      const control =
        f.kind === "text" && f.inputType === "tel"
          ? `<PhoneInput {...control} name="${f.name}" label={${label}} defaultValue={${dflt}} />`
          : f.kind === "textarea"
            ? `<Textarea {...control} name="${f.name}" defaultValue={${dflt}}${f.max === undefined ? "" : ` maxLength={${String(f.max)}}`} />`
            : `<Input {...control} name="${f.name}"${f.kind === "number" ? ` type="number"${f.decimal === true ? ' step="any"' : ""}` : f.inputType === undefined ? "" : ` type="${f.inputType}"`} defaultValue={${dflt}}${f.max === undefined ? "" : ` maxLength={${String(f.max)}}`} />`;
      return L(
        `          <Field label={${label}} error={${err}${helpProps(f.name)}>`,
        `            {(control) => ${control}}`,
        `          </Field>`,
      );
    }
  };
  const formBody = submitFields
    .map((f) =>
      readOnlyNames.has(f.name)
        ? // Inside the `row === undefined` branch there is no row to read a default from.
          readOnlyField(f, formBodyOf(f).replaceAll(`row?.${f.name} ?? ""`, '""'))
        : formBodyOf(f),
    )
    .join("\n");
  const switches = submitFields.filter((f) => f.kind === "switch");
  const ofKind = (...kinds: FormKind[]): boolean =>
    submitFields.some((f) => kinds.includes(f.kind));
  const stateful = submitFields.filter((f) =>
    ["switch", "select", "relation", "list", "date", "datetime"].includes(f.kind),
  );
  const formValues = submitFields.some((f) => f.kind === "select" && hasValues(f.name));
  const formProps = [
    ["row", `row?: ${P}Row`],
    ...(capFields.length === 0 ? [] : [["capOptions", "capOptions: Record<string, string[]>"]]),
    ...(relatedForm ? [["related", "related: RelatedChoices"]] : []),
    ...(listForm ? [["lists", "lists: FieldLists"]] : []),
  ];
  const formAction =
    canCreate && canEdit
      ? `row === undefined ? ${createM.name}${P}FormAction : ${editM.name}${P}FormAction`
      : canEdit
        ? `${editM.name}${P}FormAction`
        : `${createM?.name ?? ""}${P}FormAction`;
  const formActionImports = [
    ...(canCreate ? [`${createM.name}${P}FormAction`] : []),
    ...(canEdit ? [`${editM.name}${P}FormAction`] : []),
    ...(relatedForm ? [`search${P}RelatedAction`] : []),
    "type GeneratedState",
  ].join(", ");
  const formFile = L(
    HEADER.trimEnd(),
    '"use client";',
    "",
    `import { ${ofKind("datetime") ? "useTimeZone, " : ""}useTranslations } from "next-intl";`,
    'import Link from "@/components/ui/link";',
    "import { useActionState" + (stateful.length > 0 ? ", useState" : "") + ' } from "react";',
    'import { useErrorText } from "@/lib/api-error/use-error-text";',
    ...(capFields.some(offersLanguages)
      ? ['import { languageName } from "@/lib/i18n/languages";']
      : []),
    ...(ofKind("datetime") ? ['import { instantIn, localTimeIn } from "@/lib/i18n/day";'] : []),
    ...(relatedForm ? ['import type { RelatedChoices } from "@/lib/related";'] : []),
    ...(listForm
      ? [
          `import { ${submitFields.some((f) => f.kind === "list" && readOnlyNames.has(f.name)) ? "nameIn, " : ""}type FieldLists } from "@/lib/lists";`,
        ]
      : []),
    `import { Button, Card, CardContent, ${ofKind("date", "datetime") ? "DatePicker, " : ""}Field, InlineAlert, ${ofKind("list") ? "ListSelect, " : ""}${ofKind("relation") ? "RelatedSelect, " : ""}${submitFields.some((f) => (f.kind === "text" && f.inputType !== "tel") || f.kind === "number") ? "Input, " : ""}${submitFields.some((f) => f.kind === "text" && f.inputType === "tel") ? "PhoneInput, " : ""}${submitFields.some((f) => f.kind === "select") ? "Select, " : ""}${switches.length > 0 ? "Switch, " : ""}${submitFields.some((f) => f.kind === "textarea") ? "Textarea, " : ""}submitKeeping } from "@/components/ui";`,
    `import { ${formActionImports} } from "../actions.generated";`,
    `import type { ${P}Row } from "../schemas.generated";`,
    "",
    capFields.length === 0
      ? ""
      : L(
          'const NONE = "__none";',
          "/** Options of a select that the backend offers; keeps a saved value that is no longer offered. */",
          `function optionsOf(list: readonly string[], current: string | null | undefined, empty: boolean${capFields.some(offersLanguages) ? ", labelOf: (value: string) => string = (value) => value" : ""}) {`,
          '  const values = current !== undefined && current !== null && current !== "" && !list.includes(current) ? [...list, current] : list;',
          `  return [...(empty ? [{ value: NONE, label: "—" }] : []), ...values.map((value) => ({ value, label: ${capFields.some(offersLanguages) ? "labelOf(value)" : "value"} }))];`,
          "}",
          "",
        ),
    `/** The fields of this form: a refusal about one of them shows in it. */`,
    `const FIELDS: readonly string[] = ${JSON.stringify(submitFields.map((f) => f.name))};`,
    "",
    `/** The ${spec.module} form: creates a record, or edits \`row\`. Backend refusals show in the field or on top. */`,
    `export function ${P}Form({ ${formProps.map(([name]) => name).join(", ")} }: { ${formProps.map(([, type]) => type).join("; ")} }) {`,
    `  const t = useTranslations("${spec.module}");`,
    ...(formValues ? [VALUE_TEXT] : []),
    ...(ofKind("datetime") ? ['  const zone = useTimeZone() ?? "UTC";'] : []),
    '  const codes = useTranslations("auth.fields");',
    "  const errors = useErrorText();",
    `  const [state, action, pending] = useActionState<GeneratedState, FormData>(${formAction}, {});`,
    ...stateful.map(
      (f) =>
        `  const [${heldIn(f.name)}, set${pascal(f.name)}] = useState(${
          f.kind === "relation"
            ? `row?.${f.name} === undefined || row.${f.name} === null ? "" : String(row.${f.name})`
            : f.kind === "list"
              ? `row?.${f.name} ?? ""`
              : f.kind === "datetime"
                ? `localTimeIn(row?.${f.name}, zone)`
                : f.kind === "date"
                  ? `row?.${f.name}?.slice(0, 10) ?? ""`
                  : f.optionsFrom !== undefined
                    ? f.required
                      ? `row?.${f.name} ?? capOptions.${f.name}?.[0] ?? ""`
                      : `row?.${f.name} ?? NONE`
                    : f.kind === "select"
                      ? `row?.${f.name} ?? ${q(f.options?.[0] ?? "")}`
                      : `row?.${f.name} ?? false`
        });`,
    ),
    '  const reasons = t.raw("errors.reasons") as Record<string, string>;',
    "  const fieldError = (name: string): string | undefined => {",
    "    const code = state.fields?.[name];",
    "    if (code !== undefined) return codes(code as never);",
    "    const issue = state.issues?.find((item) => item.field === name);",
    "    if (issue !== undefined)",
    "      return errors.issueText(issue, t.has(`fields.${name}`) ? t(`fields.${name}`) : undefined);",
    '    if (state.field === name) return (state.reason === undefined ? undefined : reasons[state.reason]) ?? t("errors.backend");',
    "    return undefined;",
    "  };",
    '  const wrong = state.error === "invalid" || state.issues !== undefined;',
    "  // A rule about a field this form does not show goes on top: it is never lost",
    "  const shown = state.field !== undefined && FIELDS.includes(state.field);",
    '  const top = state.error !== undefined && state.error !== "invalid" && !shown && state.issues === undefined;',
    "  const message =",
    "    state.reason === undefined ? undefined : reasons[state.reason];",
    "  return (",
    "    <Card>",
    "      <CardContent>",
    '        <form onSubmit={submitKeeping(action)} className="flex max-w-xl flex-col gap-5">',
    '          {top ? <InlineAlert tone="danger">{message ?? t(`errors.${state.error as string}`)}</InlineAlert> : null}',
    '          {wrong ? <InlineAlert tone="danger">{t("errors.invalid")}</InlineAlert> : null}',
    ...(submitFields.some((f) => f.required)
      ? ['          <p className="text-[13px] text-muted">{t("requiredNote")}</p>']
      : []),
    `          {row === undefined ? null : <input type="hidden" name="id" value={String(row.${idField})} />}`,
    formBody,
    '          <div className="flex gap-2">',
    '            <Button type="submit" variant="primary" loading={pending}>',
    '              {row === undefined ? t("form.create") : t("form.save")}',
    "            </Button>",
    '            <Button asChild variant="ghost">',
    `              <Link href="${base}">{t("form.cancel")}</Link>`,
    "            </Button>",
    "          </div>",
    "        </form>",
    "      </CardContent>",
    "    </Card>",
    "  );",
    "}",
    "",
  );
  const deleteFile =
    deleteM === undefined
      ? ""
      : L(
          HEADER.trimEnd(),
          '"use client";',
          "",
          'import { useTranslations } from "next-intl";',
          'import { useRouter } from "next/navigation";',
          'import { useState, useTransition } from "react";',
          'import { Button, ConfirmDialog } from "@/components/ui";',
          `import { ${deleteM.name}${P}Action } from "../actions.generated";`,
          "",
          `/** Asks before deleting a ${spec.module} record: clear text, destructive button, loading state. */`,
          `export function ${P}DeleteButton({ id }: { id: string }) {`,
          `  const t = useTranslations("${spec.module}");`,
          "  const router = useRouter();",
          "  const [open, setOpen] = useState(false);",
          "  const [error, setError] = useState<string | undefined>();",
          "  const [pending, start] = useTransition();",
          "  return (",
          "    <ConfirmDialog",
          "      open={open}",
          "      onOpenChange={(next) => {",
          "        setOpen(next);",
          "        if (!next) setError(undefined);",
          "      }}",
          '      trigger={<Button variant="secondary">{t("delete.action")}</Button>}',
          '      title={t("delete.title")}',
          '      description={t("delete.body")}',
          '      confirmLabel={t("delete.action")}',
          '      cancelLabel={t("delete.cancel")}',
          "      pending={pending}",
          "      error={error}",
          "      onConfirm={() => {",
          "        start(async () => {",
          `          const result = await ${deleteM.name}${P}Action(id);`,
          "          if (result.error === undefined) {",
          `            router.push("${base}");`,
          "            router.refresh();",
          "            return;",
          "          }",
          '          const reasons = t.raw("errors.reasons") as Record<string, string>;',
          "          setError((result.reason === undefined ? undefined : reasons[result.reason]) ?? t(`errors.${result.error}`));",
          "        });",
          "      }}",
          "    />",
          "  );",
          "}",
          "",
        );
  const rowFields = Object.keys(props).filter(
    (f) => scalar(props[f] ?? {}) !== "unknown" && !ownerOnly(f),
  );
  const valueOf = (f: string): string => {
    const kind = scalar(props[f] ?? {});
    if (isRelation(f)) return `names.${f}?.[String(row.${f})] ?? ""`;
    if (isList(f)) return `nameIn(lists.${f}, row.${f})`;
    if (hasValues(f)) return `valueText("${f}", row.${f})`;
    if (props[f]?.format === "date") return dayCell(f);
    if (kind === "boolean")
      return `row.${f} === true ? t("yes") : row.${f} === false ? t("no") : ""`;
    if ((props[f]?.format ?? "") === "date-time")
      return `row.${f} === null || row.${f} === undefined ? "" : format.dateTime(new Date(row.${f}), { dateStyle: "medium", timeStyle: "short" })`;
    return kind === "string" ? `row.${f} ?? ""` : `String(row.${f} ?? "")`;
  };
  const detailPerm = getOp?.permission ?? "";
  const namedInDetail = detailOn && rowFields.some(isRelation);
  const listsInDetail = detailOn && rowFields.some(isList);
  /** What the title of a record says: its first column, or the first plain text when that one is a code or an id. */
  const firstShown = columns[0] ?? idField;
  const titleField =
    isRelation(firstShown) || isList(firstShown) || hasValues(firstShown)
      ? (columns.find(
          (c) =>
            scalar(props[c] ?? {}) === "string" &&
            props[c]?.format === undefined &&
            !isRelation(c) &&
            !isList(c) &&
            !hasValues(c),
        ) ?? idField)
      : firstShown;
  /** What the pages give to the form besides the row: the options that only the server can ask for. */
  const formOptions = (row: string): string =>
    `${capFields.length === 0 ? "" : ` capOptions={${capOptionsExpr}}`}${relatedForm ? ` related={await relatedChoices(access, ${U}_RELATIONS${row === "" ? "" : `, ${row}`})}` : ""}${listForm ? ` lists={await fieldLists(access, ${U}_LISTS${row === "" ? "" : `, [${row}]`})}` : ""}`;
  const crudPages = L(
    HEADER.trimEnd(),
    detailOn ? 'import { Fragment } from "react";' : "",
    canEdit ? 'import Link from "@/components/ui/link";' : "",
    detailOn ? 'import { notFound } from "next/navigation";' : "",
    `import { ${detailOn && rowFields.some(isDate) ? "getFormatter, " : ""}getTranslations } from "next-intl/server";`,
    ...(detailOn ? (spec.detailActions ?? []) : []).map(
      (a) => `import { ${a.component} } from "./components/${a.file}";`,
    ),
    capFields.length === 0
      ? ""
      : 'import { capabilityList } from "@/lib/capabilities";\nimport { loadCapabilities } from "@/features/auth/server";',
    listForm || listsInDetail ? 'import { fieldLists } from "@/features/lists/server";' : "",
    listsInDetail ? 'import { nameIn } from "@/lib/lists";' : "",
    relatedForm || namedInDetail
      ? `import { ${[relatedForm ? "relatedChoices" : "", namedInDetail ? "relatedNames" : ""].filter((n) => n !== "").join(", ")} } from "@/features/related";`
      : "",
    `import { ${guard !== undefined && detailOn ? "Badge, " : ""}${canEdit ? "Button, " : ""}${detailOn ? "Card, CardContent, InfoTip, LoadError, " : ""}PageHeader } from "@/components/ui";`,
    'import { can } from "@/lib/session";',
    'import { NoAccess, openPage, pageCrumbs } from "@/features/home";',
    detailOn || relatedForm || listForm
      ? `import { ${[detailOn ? `get${P}` : "", relatedForm || namedInDetail ? `${U}_RELATIONS` : "", listForm || listsInDetail ? `${U}_LISTS` : ""].filter((n) => n !== "").join(", ")} } from "./dal/${spec.module}.generated";`
      : "",
    canCreate || canEdit
      ? `import { ${P}Form } from "./components/${spec.module}-form.generated";`
      : "",
    canDelete && detailOn
      ? `import { ${P}DeleteButton } from "./components/${spec.module}-delete.generated";`
      : "",
    "",
    "const ID = /^[\\w-]{1,100}$/;",
    "",
    `/** Browser tab title of \`new\`, \`detail\` and \`edit\`: "New record · ${pascal(spec.module)}", the record, "Edit · record". */`,
    `export async function ${P}TabTitle(mode: ${detailOn ? '"new" | "detail" | "edit"' : '"new"'}${detailOn ? ", id?: string" : ""}): Promise<string> {`,
    `  const t = await getTranslations("${spec.module}");`,
    detailOn
      ? L(
          '  if (mode === "new") return `${t("new")} · ${t("title")}`;',
          `  const access = await openPage("${base}");`,
          "  const found =",
          "    access === null || id === undefined || !ID.test(id)",
          "      ? null",
          `      : await get${P}(access.session, id);`,
          "  const row = found?.ok === true ? found.value : null;",
          scalar(props[titleField] ?? {}) === "string"
            ? `  const title = row?.${titleField} ?? t("detailTitle");`
            : `  const title = row === null ? t("detailTitle") : String(row.${titleField});`,
          '  return mode === "edit" ? `${t("actions.edit")} · ${title}` : `${title} · ${t("title")}`;',
        )
      : '  return `${t("new")} · ${t("title")}`;',
    "}",
    "",
    canCreate
      ? L(
          `/** \`${base}/new\`: the create form (hidden without \`${createM.op.permission}\`). */`,
          `export async function ${P}NewPage() {`,
          `  const access = await openPage("${base}");`,
          `  if (access === null || !can(access.context, ${q(createM.op.permission)})) return <NoAccess />;`,
          `  const t = await getTranslations("${spec.module}");`,
          "  return (",
          "    <>",
          "      <PageHeader",
          '        title={t("new")}',
          '        description={t("newDescription")}',
          `        crumbs={await pageCrumbs("${base}", t("new"))}`,
          "      />",
          `      <${P}Form${formOptions("")} />`,
          "    </>",
          "  );",
          "}",
          "",
        )
      : "",
    detailOn
      ? L(
          `/** \`${base}/[id]\`: one record, with edit and delete only for who can. */`,
          `export async function ${P}DetailPage({ id }: { id: string }) {`,
          `  const access = await openPage("${base}");`,
          `  if (access === null || !can(access.context, ${q(detailPerm)})) return <NoAccess />;`,
          "  if (!ID.test(id)) notFound();",
          `  const found = await get${P}(access.session, id);`,
          "  if (!found.ok) {",
          '    if (found.error.kind === "http" && (found.error.status === 404 || found.error.status === 400)) notFound();',
          "    return <LoadError />;",
          "  }",
          "  const row = found.value;",
          `  const t = await getTranslations("${spec.module}");`,
          rowFields.some(isDate) ? "  const format = await getFormatter();" : "",
          rowFields.some(isRelation)
            ? `  const names = await relatedNames(access, ${U}_RELATIONS, [row]);`
            : "",
          listsInDetail ? `  const lists = await fieldLists(access, ${U}_LISTS, [row]);` : "",
          rowFields.some(hasValues) ? VALUE_TEXT : "",
          "  const fields: { name: string; value: string; help?: string; example?: string }[] = [",
          ...rowFields.map((f) => {
            const h = helpTexts[f];
            return `    { name: ${q(f)}, value: ${valueOf(f)}${h === undefined ? "" : `, help: t("help.${f}")${h.example === undefined ? "" : `, example: t("examples.${f}")`}`} },`;
          }),
          "  ];",
          scalar(props[titleField] ?? {}) === "string"
            ? `  const title = row.${titleField} ?? t("detailTitle");`
            : `  const title = String(row.${titleField} ?? t("detailTitle"));`,
          "  return (",
          "    <>",
          "      <PageHeader",
          "        title={title}",
          '        description={t("detailDescription")}',
          `        crumbs={await pageCrumbs("${base}", title)}`,
          "        actions={",
          "          <>",
          canEdit
            ? L(
                `            {can(access.context, ${q(editM.op.permission)}) ? (`,
                '              <Button asChild variant="primary">',
                `                <Link href={\`${base}/\${id}/edit\`}>{t("actions.edit")}</Link>`,
                "              </Button>",
                "            ) : null}",
              )
            : "",
          ...(spec.detailActions ?? []).map(
            (a) =>
              `            {can(access.context, ${q(a.permission === "update" ? (editM?.op.permission ?? "") : a.permission)}) ? <${a.component} id={id} /> : null}`,
          ),
          canDelete
            ? L(
                `            {can(access.context, ${q(deleteM.op.permission)})${guard === undefined ? "" : ` && row.${guard} !== true`} ? <${P}DeleteButton id={id} /> : null}`,
              )
            : "",
          "          </>",
          "        }",
          "      />",
          guard === undefined
            ? ""
            : `      {row.${guard} === true ? <Badge tone="accent">{t("protected")}</Badge> : null}`,
          "      <Card>",
          "        <CardContent>",
          '          <dl className="grid max-w-3xl gap-x-6 gap-y-4 sm:grid-cols-[minmax(10rem,14rem)_1fr]">',
          "            {fields.map((field) => (",
          "              <Fragment key={field.name}>",
          '                <dt className="flex items-center gap-1.5 text-sm font-semibold text-muted">',
          "                  {t(`fields.${field.name}`)}",
          "                  {field.help === undefined ? null : (",
          "                    <InfoTip",
          '                      label={t("helpMore", { field: t(`fields.${field.name}`) })}',
          "                      help={field.help}",
          "                      example={field.example}",
          '                      exampleLabel={t("exampleWord")}',
          "                    />",
          "                  )}",
          "                </dt>",
          '                <dd className="whitespace-pre-wrap break-words text-[15px]">',
          '                  {field.value === "" ? (',
          "                    <>",
          '                      <span aria-hidden="true">—</span>',
          '                      <span className="sr-only">{t("emptyValue")}</span>',
          "                    </>",
          "                  ) : (",
          "                    field.value",
          "                  )}",
          "                </dd>",
          "              </Fragment>",
          "            ))}",
          "          </dl>",
          "        </CardContent>",
          "      </Card>",
          "    </>",
          "  );",
          "}",
          "",
        )
      : "",
    canEdit
      ? L(
          `/** \`${base}/[id]/edit\`: the edit form (hidden without \`${editM.op.permission}\`). */`,
          `export async function ${P}EditPage({ id }: { id: string }) {`,
          `  const access = await openPage("${base}");`,
          `  if (access === null || !can(access.context, ${q(editM.op.permission)})) return <NoAccess />;`,
          "  if (!ID.test(id)) notFound();",
          `  const found = await get${P}(access.session, id);`,
          "  if (!found.ok) {",
          '    if (found.error.kind === "http" && (found.error.status === 404 || found.error.status === 400)) notFound();',
          "    return <LoadError />;",
          "  }",
          `  const t = await getTranslations("${spec.module}");`,
          "  return (",
          "    <>",
          "      <PageHeader",
          '        title={t("editTitle")}',
          `        crumbs={await pageCrumbs("${base}", t("editTitle"))}`,
          "      />",
          `      <${P}Form row={found.value}${formOptions("found.value")} />`,
          "    </>",
          "  );",
          "}",
          "",
        )
      : "",
  );
  const route = (importName: string, kind: "plain" | "id", mode: string): string =>
    kind === "plain"
      ? `import type { Metadata } from "next";\nimport { ${importName}, ${P}TabTitle } from "@/features/${spec.module}";\n\nexport async function generateMetadata(): Promise<Metadata> {\n  return { title: await ${P}TabTitle("${mode}") };\n}\n\nexport default function Route() {\n  return <${importName} />;\n}\n`
      : `import type { Metadata } from "next";\nimport { ${importName}, ${P}TabTitle } from "@/features/${spec.module}";\n\ntype Params = { params: Promise<{ id: string }> };\n\nexport async function generateMetadata({ params }: Params): Promise<Metadata> {\n  return { title: await ${P}TabTitle("${mode}", (await params).id) };\n}\n\nexport default async function Route({ params }: Params) {\n  return <${importName} id={(await params).id} />;\n}\n`;

  const anyBody = planned.some((m) => m.hasBody);
  const actionsExtraImports = `${formMutations.length > 0 ? 'import { redirect } from "next/navigation";\n' : ""}import type { ApiError } from "@/lib/tenshi";\nimport { errorViewOf, type ApiIssue } from "@/lib/api-error";\n${anyBody ? 'import { fieldErrorsOf } from "@/lib/validation";\n' : ""}${relatedForm ? `import type { RelatedOption, RelatedSources } from "@/lib/related";\nimport { searchRelated } from "@/features/related";\n` : ""}`;
  const actionsPrelude = L(
    "const ID_PATTERN = /^[\\w-]{1,100}$/;",
    "",
    "/** What an action answers: `ok`, or an error with the stable codes of the backend (`data.reason`, `data.field`, `data.errors`). */",
    "export type GeneratedState = {",
    "  ok?: true;",
    '  error?: "invalid" | "forbidden" | "unavailable" | "backend" | "notFound";',
    "  fields?: Partial<Record<string, string>>;",
    "  reason?: string;",
    "  field?: string;",
    "  issues?: readonly ApiIssue[];",
    "};",
    "",
    "/** Turns a failed call into a state; a 4xx keeps the stable codes of the backend, never its `info` (spec 110, section 11). */",
    "function failureOf(error: ApiError): GeneratedState {",
    "  const view = errorViewOf(error);",
    '  if (view.kind === "notFound") return { error: "notFound" };',
    '  if (view.kind === "unavailable" || view.kind === "tooMany") return { error: "unavailable" };',
    "  return {",
    '    error: view.kind === "forbidden" ? "forbidden" : "backend",',
    "    ...(view.reason === undefined ? {} : { reason: view.reason }),",
    "    ...(view.field === undefined ? {} : { field: view.field }),",
    "    ...(view.issues === undefined ? {} : { issues: view.issues }),",
    "  };",
    "}",
    "",
    'const textOf = (value: FormDataEntryValue | null): string => (typeof value === "string" ? value : "");',
  );
  const valuesFn = (m: Mutation): string =>
    L(
      `function valuesOf${pascal(m.name)}(formData: FormData): Record<string, unknown> {`,
      "  return {",
      ...m.fields.map((f) => {
        const raw = `textOf(formData.get(${q(f.name)}))`;
        if (f.kind === "switch") return `    ${f.name}: formData.get(${q(f.name)}) === "on",`;
        if (f.numeric === true)
          return `    ${f.name}: ${raw} === "" ? ${f.required ? "undefined" : "null"} : Number(${raw}),`;
        return f.required
          ? `    ${f.name}: ${raw},`
          : `    ${f.name}: ${raw} === "" ? ${f.nullable ? "null" : "undefined"} : ${raw},`;
      }),
      "  };",
      "}",
    );
  const formActionsText =
    formMutations.length === 0
      ? ""
      : `\n${L(
          ...(relatedForm
            ? [
                "/** The rows a person can choose in a field that points to another table, by what they write. */",
                `export async function search${P}RelatedAction(field: string, text: string): Promise<RelatedOption[] | null> {`,
                "  const access = await requireContext();",
                `  const sources: RelatedSources = ${U}_RELATIONS;`,
                "  return searchRelated(access, Object.hasOwn(sources, field) ? sources[field] : undefined, text);",
                "}",
                "",
              ]
            : []),
          ...formMutations.flatMap((m) => [
            valuesFn(m),
            "",
            m.hasId
              ? L(
                  `/** The form of \`${m.op.key}\`: checks, saves and goes to the record. */`,
                  `export async function ${m.name}${P}FormAction(_previous: GeneratedState, formData: FormData): Promise<GeneratedState> {`,
                  '  const id = textOf(formData.get("id"));',
                  `  const result = await ${m.name}${P}Action(id, valuesOf${pascal(m.name)}(formData));`,
                  "  if (result.error !== undefined) return result;",
                  `  redirect(\`${base}/\${id}\`);`,
                  "}",
                )
              : L(
                  `/** The form of \`${m.op.key}\`: checks, saves and goes back to the list. */`,
                  `export async function ${m.name}${P}FormAction(_previous: GeneratedState, formData: FormData): Promise<GeneratedState> {`,
                  `  const result = await ${m.name}${P}Action(valuesOf${pascal(m.name)}(formData));`,
                  "  if (result.error !== undefined) return result;",
                  `  redirect(${q(base)});`,
                  "}",
                ),
            "",
          ]),
        )}`;

  const relationsText =
    Object.keys(relations).length === 0
      ? ""
      : `\n/** The tables this one points to: where their rows come from, and the field that names each row. */\nexport const ${U}_RELATIONS = ${JSON.stringify(
          Object.fromEntries(
            Object.values(relations).map(({ field, ...source }) => [field, source]),
          ),
          null,
          2,
        )} as const satisfies RelatedSources;\n`;
  const listsUsed = Object.keys(fieldProps).flatMap((f) => {
    const type = listOf(fieldProps[f]);
    return type === null ? [] : [[f, type] as const];
  });
  const listsText =
    listsUsed.length === 0
      ? ""
      : `\n/** The fields whose options the platform edits, and the list of each one. */\nexport const ${U}_LISTS = ${JSON.stringify(Object.fromEntries(listsUsed), null, 2)} as const satisfies ListSources;\n`;
  const files: PlannedFile[] = [
    {
      path: `${dir}/schemas.generated.ts`,
      overwrite: true,
      content: `${HEADER}import { z } from "zod";\nimport type { TableSpec } from "@/lib/table";\n\nexport const ${M}Wire = z.object({\n${wire}\n});\n\nexport type ${P}Row = z.infer<typeof ${M}Wire>;\n\nexport const ${U}_COLUMNS = ${JSON.stringify(columns)} as const;\n\nexport const ${U}_TABLE: TableSpec = {\n  sorts: ${JSON.stringify(columns.filter(sortable))},\n  filters: ${JSON.stringify(filterFields)},\n  defaultSort: { sort: ${JSON.stringify(columns.find(sortable) ?? columns[0] ?? "id")}, order: "asc" },\n};\n${inputSchemas.length > 0 ? `\n${inputSchemas.join("\n\n")}\n` : ""}`,
    },
    {
      path: `${dir}/dal/${spec.module}.generated.ts`,
      overwrite: true,
      content: `${HEADER}import "server-only";\nimport { z } from "zod";\nimport { envelope, listEnvelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";\nimport type { SessionData } from "@/lib/session/payload";\n${relationsText === "" ? "" : 'import type { RelatedSources } from "@/lib/related";\n'}${listsText === "" ? "" : 'import type { ListSources } from "@/lib/lists";\n'}import { ${M}Wire, type ${P}Row${
        inputSchemas.length > 0
          ? `, ${mutations
              .map((o) => `${P}${pascal(mutationName(o))}Input`)
              .filter((n) => inputSchemas.some((s) => s.includes(`type ${n} `)))
              .map((n) => `type ${n}`)
              .join(", ")}`
          : ""
      } } from "../schemas.generated";\n${relationsText}${listsText}\n/** \`${list.key}\` with the list conventions. */\nexport async function list${P}(\n  session: SessionData,\n  query: Record<string, string | number>,\n): Promise<Result<{ rows: ${P}Row[]; total: number }, ApiError>> {\n  const result = await tenshi().request({\n    path: ${JSON.stringify(list.path)},\n    accessToken: session.at,\n    query,\n    schema: listEnvelope(${M}Wire),\n  });\n  if (!result.ok) return result;\n  return {\n    ok: true,\n    value: { rows: result.value.data, total: result.value.pagination?.total ?? result.value.data.length },\n  };\n}\n${dalFns.length > 0 ? `\n${dalFns.join("\n\n")}\n` : ""}`,
    },
    {
      path: `${dir}/nav.generated.ts`,
      overwrite: true,
      content: `${HEADER}import type { NavEntry } from "@/lib/session";\n\nexport const ${M}Nav: NavEntry[] = [\n  {\n    id: "${spec.area}.${spec.module}",\n    area: "${spec.area}",\n    labelKey: "${spec.module}.nav.title",\n    icon: "${spec.icon ?? "scroll"}",\n    href: "${base}",\n    module: "${spec.tag ?? spec.module}",\n    requires: { anyOf: ${JSON.stringify(listPermission)} },\n    order: 50,\n    mobile: "more",\n  },\n];\n`,
    },
    {
      path: `${dir}/components/${spec.module}-table.generated.tsx`,
      overwrite: true,
      content: `${HEADER}"use client";\n\nimport { Inbox${canCreate ? ", Plus" : ""} } from "lucide-react";\n${canCreate || detailOn ? 'import Link from "@/components/ui/link";\n' : ""}import { ${needsFormat ? "useFormatter, " : ""}useTranslations } from "next-intl";\nimport { ${spec.protectedWhen === undefined ? "" : "Badge, "}${canCreate ? "Button, " : ""}${detailOn ? "DropdownMenuItem, " : ""}DataTable, type DataColumn${tableFilters === "" ? "" : ", type DataFilter"} } from "@/components/ui";\nimport type { TableState } from "@/lib/table";\n${namesInList ? 'import type { RelatedNames } from "@/lib/related";\n' : ""}${listsInList ? `import { ${filterFields.some(isList) ? "filterOptions, " : ""}${columns.some(isList) ? "nameIn, " : ""}type FieldLists } from "@/lib/lists";\n` : ""}import { ${U}_TABLE, type ${P}Row } from "../schemas.generated";\n\n/** The ${spec.module} list with the standard table. */\nexport function ${P}Table({\n  rows,\n  total,\n  state,\n  error,${namesInList ? "\n  names," : ""}${listsInList ? "\n  lists," : ""}${canKeys.length > 0 ? "\n  can," : ""}\n}: {\n  rows: readonly ${P}Row[];\n  total: number;\n  state: TableState;\n  error?: boolean;${namesInList ? "\n  /** What each row of another table is called, by field and by id. */\n  names: RelatedNames;" : ""}${listsInList ? "\n  /** The options of each field that has a list, with the name of every one that a row has. */\n  lists: FieldLists;" : ""}${canKeys.length > 0 ? `\n  can: ${tableCanType};` : ""}\n}) {\n  const t = useTranslations("${spec.module}");\n${needsFormat ? "  const format = useFormatter();\n" : ""}${valuesInList ? `${VALUE_TEXT}\n` : ""}${tableFilters}  const columns: DataColumn<${P}Row>[] = [\n${tableColumns}\n  ];\n  return (\n    <DataTable\n      label={t("title")}\n      rows={rows}\n      total={total}\n      state={state}\n      spec={${U}_TABLE}\n      rowId={(row) => String(row.${idField})}\n      rowLabel={(row) => ${rowName}}\n      columns={columns}\n      filters={${tableFilters === "" ? "[]" : "filters"}}\n      searchPlaceholder={t("search")}\n      error={error}${tableExtras === "" ? "" : `\n${tableExtras}`}\n      empty={{ icon: Inbox, title: t("empty.title"), description: t("empty.body") }}\n    />\n  );\n}\n`,
    },
    {
      path: `${dir}/pages.generated.tsx`,
      overwrite: true,
      content: `${HEADER}import { getTranslations } from "next-intl/server";\nimport { PageHeader } from "@/components/ui";\n${canKeys.length > 0 ? 'import { can } from "@/lib/session";\n' : ""}import { parseTableState, toBackendQuery, type SearchParams } from "@/lib/table";\n${namesInList ? 'import { relatedNames } from "@/features/related";\n' : ""}${listsInList ? 'import { fieldLists } from "@/features/lists/server";\n' : ""}import { NoAccess, openPage, pageCrumbs } from "@/features/home";\nimport { ${namesInList ? `${U}_RELATIONS, ` : ""}${listsInList ? `${U}_LISTS, ` : ""}list${P} } from "./dal/${spec.module}.generated";\nimport { ${P}Table } from "./components/${spec.module}-table.generated";\nimport { ${U}_TABLE } from "./schemas.generated";\n\n/** \`${base}\`: the ${spec.module} list. */\nexport async function ${P}Page({ searchParams }: { searchParams: Promise<SearchParams> }) {\n  const access = await openPage("${base}");\n  if (access === null) return <NoAccess />;\n  const t = await getTranslations("${spec.module}");\n  const state = parseTableState(await searchParams, ${U}_TABLE);\n  const list = await list${P}(access.session, toBackendQuery(state));\n${namesInList ? `  const names = await relatedNames(access, ${U}_RELATIONS, list.ok ? list.value.rows : []);\n` : ""}${listsInList ? `  const lists = await fieldLists(access, ${U}_LISTS, [...(list.ok ? list.value.rows : []), state.filters]);\n` : ""}  return (\n    <>\n      <PageHeader\n        title={t("title")}\n        description={t("description")}\n        crumbs={await pageCrumbs("${base}")}\n      />\n      <${P}Table\n        rows={list.ok ? list.value.rows : []}\n        total={list.ok ? list.value.total : 0}\n        state={state}\n        error={!list.ok}${namesInList ? "\n        names={names}" : ""}${listsInList ? "\n        lists={lists}" : ""}${canKeys.length > 0 ? `\n        can={${listCan}}` : ""}\n      />\n    </>\n  );\n}\n`,
    },
    {
      path: `${dir}/index.ts`,
      overwrite: false,
      content: `export { ${P}Page } from "./pages.generated";\n${
        hasPages
          ? `export { ${[`${P}TabTitle`, canCreate ? `${P}NewPage` : "", detailOn ? `${P}DetailPage` : "", canEdit ? `${P}EditPage` : ""].filter((n) => n !== "").join(", ")} } from "./crud-pages.generated";\n`
          : ""
      }`,
    },
    {
      path: `${dir}/nav.ts`,
      overwrite: false,
      content: `export { ${M}Nav } from "./nav.generated";\n`,
    },
    {
      path: `src/app/(shell)/${spec.area}/${spec.module}/page.tsx`,
      overwrite: false,
      content: `import type { Metadata } from "next";\nimport { getTranslations } from "next-intl/server";\nimport { ${P}Page } from "@/features/${spec.module}";\n\nexport async function generateMetadata(): Promise<Metadata> {\n  return { title: (await getTranslations("${spec.module}"))("title") };\n}\n\nexport default function Route({\n  searchParams,\n}: {\n  searchParams: Promise<Record<string, string | string[] | undefined>>;\n}) {\n  return <${P}Page searchParams={searchParams} />;\n}\n`,
    },
    {
      path: `${dir}/${spec.module}.generated.test.ts`,
      overwrite: true,
      content: `${HEADER}import { describe, expect, it } from "vitest";\nimport { ${U}_COLUMNS, ${M}Wire${crudTestImports === "" ? "" : `, ${crudTestImports}`} } from "./schemas.generated";\nimport { ${M}Nav } from "./nav.generated";\n\ndescribe("${spec.module} (generated)", () => {\n  it("accepts a row shaped like the contract", () => {\n    const row = {\n${sample}\n    };\n    expect(${M}Wire.safeParse(row).success).toBe(true);\n  });\n\n  it("shows only columns that the row has", () => {\n    for (const column of ${U}_COLUMNS) expect(Object.keys(${M}Wire.shape)).toContain(column);\n  });\n\n  it("asks for the permission of the list operation in the menu", () => {\n    expect(${M}Nav[0]?.requires).toEqual({ anyOf: ${JSON.stringify(listPermission)} });\n  });${crudTests}\n});\n`,
    },
    ...languages.map((language) => {
      const { json, untranslated } = featureMessages(contractTexts, language);
      return {
        path: `${dir}/messages/${language}.json`,
        overwrite: false,
        content: json,
        texts: { language, untranslated },
      };
    }),
  ];
  if (actionFns.length > 0) {
    files.push({
      path: `${dir}/actions.generated.ts`,
      overwrite: true,
      content: `${HEADER}"use server";\n\nimport { revalidatePath } from "next/cache";\nimport { can } from "@/lib/session";\nimport { requireContext } from "@/features/auth/server";\n${actionsExtraImports}import { ${[...(relatedForm ? [`${U}_RELATIONS`] : []), ...new Set(mutations.map((o) => `${mutationName(o)}${P}`))].join(", ")} } from "./dal/${spec.module}.generated";\n${inputSchemas.length > 0 ? `import { ${[...inputSchemas.map((s) => /export const (\w+)/.exec(s)?.[1] ?? "")].join(", ")} } from "./schemas.generated";\n` : ""}\n${actionsPrelude}\n\n${actionFns.join("\n\n")}\n${formActionsText}`,
    });
  }
  if (canCreate || canEdit)
    files.push({
      path: `${dir}/components/${spec.module}-form.generated.tsx`,
      overwrite: true,
      content: formFile,
    });
  if (canDelete && detailOn)
    files.push({
      path: `${dir}/components/${spec.module}-delete.generated.tsx`,
      overwrite: true,
      content: deleteFile,
    });
  if (hasPages) {
    files.push({ path: `${dir}/crud-pages.generated.tsx`, overwrite: true, content: crudPages });
    const routeDir = `src/app/(shell)/${spec.area}/${spec.module}`;
    if (canCreate)
      files.push({
        path: `${routeDir}/new/page.tsx`,
        overwrite: false,
        content: route(`${P}NewPage`, "plain", "new"),
      });
    if (detailOn)
      files.push({
        path: `${routeDir}/[id]/page.tsx`,
        overwrite: false,
        content: route(`${P}DetailPage`, "id", "detail"),
      });
    if (canEdit)
      files.push({
        path: `${routeDir}/[id]/edit/page.tsx`,
        overwrite: false,
        content: route(`${P}EditPage`, "id", "edit"),
      });
  }
  return files;
}

/** Adds the menu entries of the feature to `src/features/navigation.ts` (idempotent). */
export function registerNav(text: string, module: string): string {
  const name = `${camel(module)}Nav`;
  if (text.includes(name)) return text;
  const lines = text.split("\n");
  const lastImport = lines.map((l) => l.startsWith("import ")).lastIndexOf(true);
  lines.splice(lastImport + 1, 0, `import { ${name} } from "./${module}/nav";`);
  return lines
    .join("\n")
    .replace(/(export const allNav = \[[^\]]*?)[,\s]*\];/, (_, entries: string) =>
      entries.includes("\n") ? `${entries},\n  ...${name},\n];` : `${entries}, ...${name}];`,
    );
}

/** Adds the message loaders of the feature to `src/messages/features.ts`, one per language (idempotent). */
export function registerMessages(
  text: string,
  module: string,
  languages: readonly Language[] = LANGUAGES,
): string {
  return languages.reduce((source, language) => {
    const file = `features/${module}/messages/${language}.json`;
    if (source.includes(file)) return source;
    return source.replace(
      new RegExp(`(  "?${language}"?: \\[\\n[\\s\\S]*?)(\\n  \\],)`),
      `$1\n    async () => (await import("../${file}")).default,$2`,
    );
  }, text);
}

const KINDS: readonly FeatureKind[] = ["read-only", "detail", "dashboard", "crud", "wizard"];

const csv = (text: string): string[] =>
  text
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s !== "");

/** What the person answers about one screen (or the flags, with `--defaults`); `null` when an answer is not valid. */
async function askSpec(
  doc: OpenApiDoc,
  target: FeatureTarget,
  args: ReturnType<typeof parseArgs>,
  io: CliIo,
): Promise<FeatureSpec | null> {
  let kind = typeof args.flags.kind === "string" ? args.flags.kind : "";
  let area = typeof args.flags.area === "string" ? args.flags.area : "";
  let operations: string[] = [];
  let columns: string[] = [];
  const usual = areaOf(doc, target);
  if (io.ask !== undefined && args.flags.yes === undefined && args.flags.defaults === undefined) {
    const ops = operationsOf(doc, target.tag ?? target.module).filter(
      (op) => target.tag === undefined || plain(tableOfPath(op.path)) === plain(target.module),
    );
    const rolesText = io.files.read(io.files.join(io.cwd, ".tenshi-frontend", "roles.json"));
    const roles = rolesText === null ? null : (JSON.parse(rolesText) as RolesFile);
    const report =
      roles === null ? null : roleReport(ops.map((o) => o.permission).filter(Boolean), roles);
    io.out(`Operations of ${target.module} (permission) [roles that hold it]:`);
    for (const op of ops) {
      const holders = report?.holders[op.permission];
      io.out(
        `  ${op.key}  ${op.permission}${holders === undefined ? "" : `  [${holders.join(", ") || "no role"}]`}`,
      );
    }
    if (roles === null) io.out("(Run `tf roles` to see which roles hold each permission.)");
    if (kind === "")
      kind = (await io.ask(`What is the screen for? (${KINDS.join("/")}) [read-only]: `)).trim();
    if (kind === "crud" || kind === "wizard" || kind === "")
      operations = csv(await io.ask("Operations to include, comma separated [all]: "));
    if (area === "") area = (await io.ask(`Area (app/org/platform) [${usual}]: `)).trim();
    columns = csv(await io.ask("Columns of the list, comma separated [first five]: "));
  }
  kind = kind === "" ? "read-only" : kind;
  area = area === "" ? usual : area;
  if (!KINDS.includes(kind as FeatureKind) || !["app", "org", "platform"].includes(area))
    return null;
  return {
    module: target.module,
    ...(target.tag === undefined ? {} : { tag: target.tag }),
    kind: kind as FeatureKind,
    area: area as Area,
    ...(typeof args.flags.icon === "string" ? { icon: args.flags.icon } : {}),
    ...(operations.length > 0 ? { operations } : {}),
    ...(columns.length > 0 ? { list: { columns } } : {}),
  };
}

/** The names a menu entry can use as its icon (`src/components/shell/icons.tsx`); empty when the file is not there. */
function iconNames(io: CliIo): string[] {
  const text = io.files.read(io.files.join(io.cwd, "src", "components", "shell", "icons.tsx"));
  const table = /const icons[^{]*\{([\s\S]*?)\n\};/.exec(text ?? "")?.[1] ?? "";
  return [...table.matchAll(/^ {2}(\w+): /gm)].map((match) => match[1] ?? "").sort();
}

/** `generate feature <module or table> [--kind= --area= --icon= --spec=file --dry-run --defaults]`. */
export async function runGenerate(argv: readonly string[], io: CliIo): Promise<number> {
  const [what, module, ...rest] = argv;
  if (what !== "feature" || module === undefined) {
    io.err(
      "Usage: generate feature <module or table> [--kind= --area= --icon= --spec=<file> --dry-run]",
    );
    return 2;
  }
  const args = parseArgs(rest);
  const icon = typeof args.flags.icon === "string" ? args.flags.icon : undefined;
  const icons = icon === undefined ? [] : iconNames(io);
  if (icon !== undefined && icons.length > 0 && !icons.includes(icon)) {
    io.err(`There is no icon called "${icon}". Choose one: ${icons.join(", ")}.`);
    return 2;
  }
  const raw = io.files.read(io.files.join(io.cwd, "contract", "openapi.json"));
  if (raw === null) {
    io.err("contract/openapi.json is missing: run `contract sync` first.");
    return 1;
  }
  const doc = JSON.parse(raw) as OpenApiDoc;
  const specFile = typeof args.flags.spec === "string" ? args.flags.spec : null;
  const specs: FeatureSpec[] = [];
  if (specFile !== null) {
    const text = io.files.read(io.files.join(io.cwd, specFile));
    if (text === null) {
      io.err(`Spec file not found: ${specFile}`);
      return 1;
    }
    specs.push(JSON.parse(text) as FeatureSpec);
  } else {
    const { targets, others, known } = targetsOf(doc, module);
    if (targets.length === 0) {
      io.err(
        `Nothing is called "${module}" in contract/openapi.json. After a change of the backend run \`contract sync\` first. The names you can ask for: ${known.join(", ")}`,
      );
      return 1;
    }
    if (targets.length > 1)
      io.out(
        `"${module}" has ${String(targets.length)} tables, so it gets one screen for each: ${targets.map((t) => t.module).join(", ")}`,
      );
    if (others.length > 0)
      io.out(
        `"${module}" also has: ${others.join(", ")} (each one is its own screen: \`generate feature <name>\`)`,
      );
    for (const target of targets) {
      const spec = await askSpec(doc, target, args, io);
      if (spec === null) {
        io.err("Invalid --kind or --area.");
        return 2;
      }
      specs.push(spec);
    }
  }
  const languages = languagesToWrite(io);
  const plans: { spec: FeatureSpec; plan: PlannedFile[] }[] = [];
  const dry = args.flags["dry-run"] === true;
  try {
    // Every screen is planned before any is written: a mistake in one leaves nothing half done
    for (const spec of specs) {
      const plan = planFeature(doc, spec, languages);
      const format = io.format;
      if (!dry && format !== undefined)
        for (const file of plan)
          file.content = await format(io.files.join(io.cwd, file.path), file.content);
      plans.push({ spec, plan });
    }
  } catch (error) {
    io.err(error instanceof Error ? error.message : "Could not plan the feature.");
    return 1;
  }
  for (const { spec, plan } of plans) writeFeature(spec, plan, languages, dry, io);
  return 0;
}

function writeFeature(
  spec: FeatureSpec,
  plan: readonly PlannedFile[],
  languages: readonly Language[],
  dry: boolean,
  io: CliIo,
): void {
  const specPath = `.tenshi-frontend/specs/${spec.module}.json`;
  const specText = JSON.stringify(spec, null, 2) + "\n";
  const marks: { language: Language; keys: readonly string[] }[] = [];
  const files: PlannedFile[] = [...plan, { path: specPath, content: specText, overwrite: true }];
  for (const file of files) {
    const full = io.files.join(io.cwd, file.path);
    const exists = io.files.exists(full);
    const action = exists && !file.overwrite ? "skip (exists)" : exists ? "overwrite" : "create";
    io.out(`${dry ? "[dry-run] " : ""}${action}  ${file.path}`);
    if (!dry && !(exists && !file.overwrite)) io.files.write(full, file.content);
    if (file.texts !== undefined && !exists && file.texts.untranslated.length > 0)
      marks.push({ language: file.texts.language, keys: file.texts.untranslated });
  }
  if (marks.length > 0) {
    io.out(
      `${dry ? "[dry-run] " : ""}translate by hand: the labels and the help of the contract are in English in ${marks
        .map((mark) => `${mark.language}.json`)
        .join(", ")} (\`npm run messages\` lists them)`,
    );
    if (!dry) markUntranslated(io, spec.module, marks);
  }
  const registrations: [string, (text: string, m: string) => string][] = [
    ["src/features/navigation.ts", registerNav],
    ["src/messages/features.ts", (text, m) => registerMessages(text, m, languages)],
  ];
  for (const [path, apply] of registrations) {
    const full = io.files.join(io.cwd, path);
    const before = io.files.read(full);
    if (before === null) continue;
    // A clone on Windows has CRLF: the change is made on LF, and the file keeps the line endings it had
    const lf = before.replace(/\r\n/g, "\n");
    const after = apply(lf, spec.module);
    if (after === lf) {
      if (!lf.includes(spec.module) && !lf.includes(`${camel(spec.module)}Nav`))
        io.err(`${path} was not changed: add "${spec.module}" to it by hand, as the others are.`);
      continue;
    }
    io.out(`${dry ? "[dry-run] " : ""}register  ${path}`);
    if (!dry) io.files.write(full, before === lf ? after : after.replace(/\n/g, "\r\n"));
  }
}
