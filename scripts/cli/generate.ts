import { parseArgs } from "./args";
import type { CliIo } from "./io";

/** What the screen is for (specs/050 "It asks before it writes"). */
export type FeatureKind = "read-only" | "detail" | "dashboard" | "crud" | "wizard";
export type Area = "app" | "org" | "platform";

export interface FeatureSpec {
  module: string;
  kind: FeatureKind;
  area: Area;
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
  /** Texts of `data.reason` values of the backend (`invalid_type`), when the contract does not document them. */
  reasons?: Record<string, { en: string; es: string }>;
  /** Columns whose value is a code of the backend (`status`): the cell shows `values.<column>.<value>` of the messages. */
  valueLabels?: string[];
}

export interface PlannedFile {
  path: string;
  content: string;
  /** `*.generated.*` files are rewritten each time; the rest are written only when they do not exist. */
  overwrite: boolean;
}

interface SchemaProp {
  type?: unknown;
  format?: string;
  maxLength?: number;
  title?: string;
  description?: string;
  "x-label"?: string;
  example?: unknown;
  enum?: unknown[];
  readOnly?: boolean;
}
interface SchemaObject {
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
const words = (text: string): string => {
  const spaced = text.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
};

function responseRef(op: OpenApiOperation): string | null {
  const schema = op.responses?.["200"]?.content?.["application/json"]?.schema as
    { properties?: { data?: { items?: { $ref?: string } } } } | undefined;
  const ref = schema?.properties?.data?.items?.$ref;
  return ref === undefined ? null : (ref.split("/").pop() ?? null);
}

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
 * Spanish keeps the humanized name: translate it by hand in `messages/es.json` (see docs/es/generator.md).
 */
function labelOf(name: string, prop: SchemaProp | undefined, lang: "en" | "es"): string {
  if (lang === "en") {
    const fromContract = [prop?.["x-label"], prop?.title, prop?.description].find(
      (text) => text !== undefined && text.trim() !== "" && text.length <= 60,
    );
    if (fromContract !== undefined) return fromContract.trim();
  }
  return words(name);
}

type FormKind = "text" | "textarea" | "number" | "switch" | "select";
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
}

/** One line unless the contract allows more than 255 characters; `*_url` is a URL, `email`/`*_email` an address. */
export function stringControl(
  name: string,
  prop: SchemaProp,
): {
  kind: "text" | "textarea" | "select";
  inputType?: "url" | "email" | "tel";
  options?: string[];
} {
  const options = (prop.enum ?? []).filter((v): v is string => typeof v === "string");
  if (options.length > 0) return { kind: "select", options };
  if (name === "url" || name.endsWith("_url")) return { kind: "text", inputType: "url" };
  if (name === "email" || name.endsWith("_email")) return { kind: "text", inputType: "email" };
  if (
    prop.format === "tel" ||
    /^(phone|telefono|tel|mobile)$|_(phone|telefono|tel|mobile)$/.test(name)
  )
    return { kind: "text", inputType: "tel" };
  if ((prop.maxLength ?? 0) > 255) return { kind: "textarea" };
  return { kind: "text" };
}
const NOT_IN_FORM = /^(id|is_deleted|created_date|updated_date|created_at|updated_at)$/;

/** Zod rule of one form field. Messages are field codes of `auth.fields` (`required`, `tooLong`). */
function formZod(f: FormField): string {
  const max = f.max === undefined ? "" : `.max(${String(f.max)}, "tooLong")`;
  if (f.kind === "switch") return f.required ? "z.boolean()" : "z.boolean().nullish()";
  if (f.kind === "number")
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
  if (!required || nullable) return scalar(prop) === "unknown" ? base : `${base}.nullish()`;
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

const HEADER =
  "// Generated by `npm run tf -- generate feature`. Do not edit: change the spec file and generate again.\n";

/** Pure plan: the same contract and spec always give the same files. */
export function planFeature(doc: OpenApiDoc, spec: FeatureSpec): PlannedFile[] {
  const ops = operationsOf(doc, spec.module);
  const writes = spec.kind === "crud" || spec.kind === "wizard";
  const picked = ops.filter(
    (op) =>
      (spec.operations === undefined ||
        spec.operations.length === 0 ||
        spec.operations.includes(op.key)) &&
      (writes || op.method === "GET"),
  );
  const list = picked.find((op) => op.method === "GET" && op.path.endsWith("get_all"));
  if (list === undefined)
    throw new Error(`The module "${spec.module}" has no list operation (GET .../get_all).`);
  // A module (tag) can hold several resources (/Notification/*, /usernotification/*): one screen is one resource.
  const resource = (path: string): string => (path.split("/")[1] ?? "").toLowerCase();
  const chosen = picked.filter((op) => resource(op.path) === resource(list.path));
  const listOp = doc.paths[list.path]?.get;
  const schemaName = listOp === undefined ? null : responseRef(listOp);
  const row = schemaName === null ? undefined : doc.components?.schemas?.[schemaName];
  const props = row?.properties ?? {};
  if (Object.keys(props).length === 0)
    throw new Error(
      `The list response of ${list.key} has no typed rows in the contract (data is untyped): the backend must declare the row schema before the screen can be generated.`,
    );
  const fields = Object.keys(props).sort((a, b) => a.localeCompare(b));
  const columns =
    spec.list?.columns ??
    Object.keys(props)
      .filter((f) => f !== "id" && !f.startsWith("is_") && scalar(props[f] ?? {}) !== "unknown")
      .slice(0, 5);
  const M = camel(spec.module);
  const P = pascal(spec.module);
  const U = spec.module.toUpperCase();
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
            kind:
              optionsFrom !== undefined && kind === "string"
                ? "select"
                : (control?.kind ?? (kind === "number" ? "number" : "switch")),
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
  if (detailOn)
    dalFns.unshift(
      `/** \`${getOp.key}\`: one row by id. */\nexport async function get${P}(\n  session: SessionData,\n  id: string,\n): Promise<Result<${P}Row, ApiError>> {\n  const result = await tenshi().request({\n    path: ${JSON.stringify(getOp.path)},\n    accessToken: session.at,\n    query: { id },\n    schema: envelope(${M}Wire),\n  });\n  if (!result.ok) return result;\n  return { ok: true, value: result.value.data };\n}`,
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
        help: description === "" ? labelOf(f, p, "en") : description,
        ...(spec.helpNoExample?.includes(f) === true ? {} : { example: "" }),
      };
      continue;
    }
    if (description === "" || description === labelOf(f, p, "en")) continue;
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

  const messages = (lang: "en" | "es") =>
    JSON.stringify(
      {
        [spec.module]: {
          nav: { title: pascal(spec.module) },
          title: pascal(spec.module),
          description:
            lang === "en"
              ? `The ${spec.module} of the platform.`
              : `Lo de ${spec.module} en la plataforma.`,
          search: lang === "en" ? "Search" : "Buscar",
          yes: lang === "en" ? "Yes" : "Sí",
          no: "No",
          empty: {
            title: lang === "en" ? "Nothing here yet" : "Aún no hay nada",
            body:
              lang === "en" ? "Nothing matches these filters." : "Nada coincide con estos filtros.",
          },
          columns: Object.fromEntries(columns.map((c) => [c, labelOf(c, props[c], lang)])),
          ...(hasPages
            ? {
                fields: Object.fromEntries(
                  Object.keys(fieldProps)
                    .sort((a, b) => a.localeCompare(b))
                    .filter((f) => scalar(fieldProps[f] ?? {}) !== "unknown")
                    .map((f) => [f, labelOf(f, fieldProps[f], lang)]),
                ),
                helpMore: lang === "en" ? "More about {field}" : "Más sobre {field}",
                exampleWord: lang === "en" ? "Example" : "Ejemplo",
                // Spanish starts as a copy of the English text: translate it by hand (the generator prints the keys).
                help: Object.fromEntries(Object.entries(helpTexts).map(([f, h]) => [f, h.help])),
                examples: Object.fromEntries(
                  Object.entries(helpTexts).flatMap(([f, h]) =>
                    h.example === undefined || h.example === "" ? [] : [[f, h.example]],
                  ),
                ),
                new: lang === "en" ? "New record" : "Nuevo registro",
                newDescription:
                  lang === "en" ? "Fill in the fields and save." : "Completa los campos y guarda.",
                requiredNote:
                  lang === "en"
                    ? "Fields marked with * are required."
                    : "Los campos con * son obligatorios.",
                editTitle: lang === "en" ? "Edit record" : "Editar registro",
                detailTitle: lang === "en" ? "Record" : "Registro",
                emptyValue: lang === "en" ? "Empty" : "Vacío",
                ...(spec.protectedWhen === undefined
                  ? {}
                  : { protected: lang === "en" ? "System" : "Sistema" }),
                detailDescription:
                  lang === "en"
                    ? "Everything saved about this record."
                    : "Todo lo guardado de este registro.",
                actions: {
                  open: lang === "en" ? "Open" : "Abrir",
                  edit: lang === "en" ? "Edit" : "Editar",
                },
                form: {
                  create: lang === "en" ? "Create" : "Crear",
                  save: lang === "en" ? "Save changes" : "Guardar cambios",
                  cancel: lang === "en" ? "Cancel" : "Cancelar",
                },
                delete: {
                  action: lang === "en" ? "Delete" : "Eliminar",
                  title: lang === "en" ? "Delete this record?" : "¿Eliminar este registro?",
                  body:
                    lang === "en"
                      ? "It will be removed from the list. This cannot be undone from here."
                      : "Saldrá de la lista. Desde aquí no se puede deshacer.",
                  cancel: lang === "en" ? "Cancel" : "Cancelar",
                },
                errors: {
                  forbidden:
                    lang === "en"
                      ? "You do not have permission to do this."
                      : "No tienes permiso para hacer esto.",
                  invalid:
                    lang === "en"
                      ? "It was not saved: fill in or fix the highlighted fields."
                      : "No se guardó: completa o corrige los campos marcados.",
                  unavailable:
                    lang === "en"
                      ? "The service did not answer. Try again in a moment."
                      : "El servicio no respondió. Inténtalo de nuevo en un momento.",
                  backend:
                    lang === "en"
                      ? "The server refused the change."
                      : "El servidor rechazó el cambio.",
                  notFound:
                    lang === "en" ? "This record no longer exists." : "Este registro ya no existe.",
                  reasons: Object.fromEntries(
                    Object.entries(spec.reasons ?? {}).map(([reason, text]) => [
                      reason,
                      text[lang],
                    ]),
                  ),
                },
              }
            : {}),
        },
      },
      null,
      2,
    ) + "\n";

  // The backend says which columns a list sorts by (`sort` enum); the others get no sort button
  const sortEnum = listOp?.parameters?.find((p) => p.name === "sort")?.schema?.enum;
  const sortable = (c: string): boolean =>
    sortEnum === undefined || sortEnum.length === 0 || sortEnum.includes(c);
  const sortKeyLine = (c: string): string => (sortable(c) ? `\n      sortKey: "${c}",` : "");
  const cell = (c: string): string => {
    const kind = scalar(props[c] ?? {});
    if (spec.valueLabels?.includes(c) === true)
      return `row.${c} === null || row.${c} === undefined || row.${c} === "" ? t("values.none") : t(\`values.${c}.\${row.${c}}\`)`;
    if (kind === "boolean")
      return `row.${c} === true ? t("yes") : row.${c} === false ? t("no") : ""`;
    if ((props[c]?.format ?? "") === "date-time")
      return `row.${c} === null || row.${c} === undefined ? "" : format.dateTime(new Date(row.${c}), { dateStyle: "medium", timeStyle: "short" })`;
    return kind === "unknown" ? `String(row.${c} ?? "")` : `row.${c} ?? ""`;
  };
  const tableColumns = columns
    .map((c, index) =>
      index === 0
        ? `    {\n      id: "${c}",\n      header: t("columns.${c}"),${sortKeyLine(c)}\n      fixed: true,\n      card: "title",\n      cell: (row) => ${
            spec.protectedWhen === undefined
              ? cell(c)
              : `(\n        <>\n          {${cell(c)}}\n          {row.${spec.protectedWhen} === true ? (\n            <Badge tone="accent" className="ms-2">\n              {t("protected")}\n            </Badge>\n          ) : null}\n        </>\n      )`
          },\n    },`
        : `    {\n      id: "${c}",\n      header: t("columns.${c}"),${sortKeyLine(c)}\n      priority: ${Math.min(index + 1, 4)},\n      cell: (row) => ${cell(c)},\n    },`,
    )
    .join("\n");
  const needsFormat = columns.some((c) => (props[c]?.format ?? "") === "date-time");

  // Forms, detail page and delete confirmation (crud / detail). Every piece is hidden when the user lacks its permission.
  const L = (...lines: string[]): string => lines.join("\n");
  const q = (text: string): string => JSON.stringify(text);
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
    f.kind === "number" ? "1" : f.kind === "switch" ? "true" : q("sample");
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
      f.kind === "switch"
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
          `          <input type="hidden" name="${f.name}" value="on" disabled={!${camel(f.name)}} />`,
          `          <div className="flex items-center justify-between gap-4">`,
          `            <span className="text-sm font-semibold">{${label}}</span>`,
          `            <Switch label={${label}} checked={${camel(f.name)}} onCheckedChange={set${pascal(f.name)}} />`,
          `          </div>`,
        );
      if (f.kind === "select" && f.optionsFrom !== undefined)
        return L(
          `          <Field label={${label}} error={${err}${helpProps(f.name)}>`,
          `            {(control) => (`,
          `              <>`,
          `                <input type="hidden" name="${f.name}" value={${camel(f.name)} === NONE ? "" : ${camel(f.name)}} />`,
          `                <Select id={control.id} label={${label}} value={${camel(f.name)}} onValueChange={set${pascal(f.name)}} options={optionsOf(capOptions.${f.name} ?? [], row?.${f.name}, ${f.required ? "false" : "true"})} />`,
          `              </>`,
          `            )}`,
          `          </Field>`,
        );
      if (f.kind === "select")
        return L(
          `          <Field label={${label}} error={${err}${helpProps(f.name)}>`,
          `            {(control) => (`,
          `              <Select id={control.id} label={${label}} name="${f.name}" value={${camel(f.name)}} onValueChange={set${pascal(f.name)}} options={${JSON.stringify(f.options ?? [])}.map((value) => ({ value, label: value }))} />`,
          `            )}`,
          `          </Field>`,
        );
      const control =
        f.kind === "text" && f.inputType === "tel"
          ? `<PhoneInput {...control} name="${f.name}" label={${label}} defaultValue={${dflt}} />`
          : f.kind === "textarea"
            ? `<Textarea {...control} name="${f.name}" defaultValue={${dflt}}${f.max === undefined ? "" : ` maxLength={${String(f.max)}}`} />`
            : `<Input {...control} name="${f.name}"${f.kind === "number" ? ' type="number"' : f.inputType === undefined ? "" : ` type="${f.inputType}"`} defaultValue={${dflt}}${f.max === undefined ? "" : ` maxLength={${String(f.max)}}`} />`;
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
  const stateful = submitFields.filter((f) => f.kind === "switch" || f.kind === "select");
  const formAction =
    canCreate && canEdit
      ? `row === undefined ? ${createM.name}${P}FormAction : ${editM.name}${P}FormAction`
      : canEdit
        ? `${editM.name}${P}FormAction`
        : `${createM?.name ?? ""}${P}FormAction`;
  const formActionImports = [
    ...(canCreate ? [`${createM.name}${P}FormAction`] : []),
    ...(canEdit ? [`${editM.name}${P}FormAction`] : []),
    "type GeneratedState",
  ].join(", ");
  const formFile = L(
    HEADER.trimEnd(),
    '"use client";',
    "",
    'import { useTranslations } from "next-intl";',
    'import Link from "next/link";',
    "import { useActionState" + (stateful.length > 0 ? ", useState" : "") + ' } from "react";',
    'import { useErrorText } from "@/lib/api-error/use-error-text";',
    `import { Button, Card, CardContent, Field, InlineAlert, ${submitFields.some((f) => (f.kind === "text" && f.inputType !== "tel") || f.kind === "number") ? "Input, " : ""}${submitFields.some((f) => f.kind === "text" && f.inputType === "tel") ? "PhoneInput, " : ""}${submitFields.some((f) => f.kind === "select") ? "Select, " : ""}${switches.length > 0 ? "Switch, " : ""}${submitFields.some((f) => f.kind === "textarea") ? "Textarea, " : ""}submitKeeping } from "@/components/ui";`,
    `import { ${formActionImports} } from "../actions.generated";`,
    `import type { ${P}Row } from "../schemas.generated";`,
    "",
    capFields.length === 0
      ? ""
      : L(
          'const NONE = "__none";',
          "/** Options of a select that the backend offers; keeps a saved value that is no longer offered. */",
          "function optionsOf(list: readonly string[], current: string | null | undefined, empty: boolean) {",
          '  const values = current !== undefined && current !== null && current !== "" && !list.includes(current) ? [...list, current] : list;',
          '  return [...(empty ? [{ value: NONE, label: "—" }] : []), ...values.map((value) => ({ value, label: value }))];',
          "}",
          "",
        ),
    `/** The ${spec.module} form: creates a record, or edits \`row\`. Backend refusals show in the field or on top. */`,
    capFields.length === 0
      ? `export function ${P}Form({ row }: { row?: ${P}Row }) {`
      : `export function ${P}Form({ row, capOptions }: { row?: ${P}Row; capOptions: Record<string, string[]> }) {`,
    `  const t = useTranslations("${spec.module}");`,
    '  const codes = useTranslations("auth.fields");',
    "  const errors = useErrorText();",
    `  const [state, action, pending] = useActionState<GeneratedState, FormData>(${formAction}, {});`,
    ...stateful.map(
      (f) =>
        `  const [${camel(f.name)}, set${pascal(f.name)}] = useState(${
          f.optionsFrom !== undefined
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
    '  const top = state.error !== undefined && state.error !== "invalid" && state.field === undefined && state.issues === undefined;',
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
  const rowFields = Object.keys(props).filter((f) => scalar(props[f] ?? {}) !== "unknown");
  const valueOf = (f: string): string => {
    const kind = scalar(props[f] ?? {});
    if (kind === "boolean")
      return `row.${f} === true ? t("yes") : row.${f} === false ? t("no") : ""`;
    if ((props[f]?.format ?? "") === "date-time")
      return `row.${f} === null || row.${f} === undefined ? "" : format.dateTime(new Date(row.${f}), { dateStyle: "medium", timeStyle: "short" })`;
    return kind === "string" ? `row.${f} ?? ""` : `String(row.${f} ?? "")`;
  };
  const detailPerm = getOp?.permission ?? "";
  const crudPages = L(
    HEADER.trimEnd(),
    detailOn ? 'import { Fragment } from "react";' : "",
    canEdit ? 'import Link from "next/link";' : "",
    detailOn ? 'import { notFound } from "next/navigation";' : "",
    `import { ${detailOn && rowFields.some((f) => (props[f]?.format ?? "") === "date-time") ? "getFormatter, " : ""}getTranslations } from "next-intl/server";`,
    ...(detailOn ? (spec.detailActions ?? []) : []).map(
      (a) => `import { ${a.component} } from "./components/${a.file}";`,
    ),
    capFields.length === 0
      ? ""
      : 'import { capabilityList } from "@/lib/capabilities";\nimport { loadCapabilities } from "@/features/auth/server";',
    `import { ${guard !== undefined && detailOn ? "Badge, " : ""}${canEdit ? "Button, " : ""}${detailOn ? "Card, CardContent, InfoTip, LoadError, " : ""}PageHeader } from "@/components/ui";`,
    'import { can } from "@/lib/session";',
    'import { NoAccess, openPage, pageCrumbs } from "@/features/home";',
    detailOn ? `import { get${P} } from "./dal/${spec.module}.generated";` : "",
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
          scalar(props[columns[0] ?? idField] ?? {}) === "string"
            ? `  const title = row?.${columns[0] ?? idField} ?? t("detailTitle");`
            : `  const title = row === null ? t("detailTitle") : String(row.${columns[0] ?? idField});`,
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
          capFields.length === 0
            ? `      <${P}Form />`
            : `      <${P}Form capOptions={${capOptionsExpr}} />`,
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
          rowFields.some((f) => (props[f]?.format ?? "") === "date-time")
            ? "  const format = await getFormatter();"
            : "",
          "  const fields: { name: string; value: string; help?: string; example?: string }[] = [",
          ...rowFields.map((f) => {
            const h = helpTexts[f];
            return `    { name: ${q(f)}, value: ${valueOf(f)}${h === undefined ? "" : `, help: t("help.${f}")${h.example === undefined ? "" : `, example: t("examples.${f}")`}`} },`;
          }),
          "  ];",
          scalar(props[columns[0] ?? idField] ?? {}) === "string"
            ? `  const title = row.${columns[0] ?? idField} ?? t("detailTitle");`
            : `  const title = String(row.${columns[0] ?? idField} ?? t("detailTitle"));`,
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
          capFields.length === 0
            ? `      <${P}Form row={found.value} />`
            : `      <${P}Form row={found.value} capOptions={${capOptionsExpr}} />`,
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
  const actionsExtraImports = `${formMutations.length > 0 ? 'import { redirect } from "next/navigation";\n' : ""}import type { ApiError } from "@/lib/tenshi";\nimport { errorViewOf, type ApiIssue } from "@/lib/api-error";\n${anyBody ? 'import { fieldErrorsOf } from "@/lib/validation";\n' : ""}`;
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
        if (f.kind === "number")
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

  const files: PlannedFile[] = [
    {
      path: `${dir}/schemas.generated.ts`,
      overwrite: true,
      content: `${HEADER}import { z } from "zod";\nimport type { TableSpec } from "@/lib/table";\n\nexport const ${M}Wire = z.object({\n${wire}\n});\n\nexport type ${P}Row = z.infer<typeof ${M}Wire>;\n\nexport const ${U}_COLUMNS = ${JSON.stringify(columns)} as const;\n\nexport const ${U}_TABLE: TableSpec = {\n  sorts: ${JSON.stringify(columns.filter(sortable))},\n  filters: [],\n  defaultSort: { sort: ${JSON.stringify(columns.find(sortable) ?? columns[0] ?? "id")}, order: "asc" },\n};\n${inputSchemas.length > 0 ? `\n${inputSchemas.join("\n\n")}\n` : ""}`,
    },
    {
      path: `${dir}/dal/${spec.module}.generated.ts`,
      overwrite: true,
      content: `${HEADER}import "server-only";\nimport { z } from "zod";\nimport { envelope, listEnvelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";\nimport type { SessionData } from "@/lib/session/payload";\nimport { ${M}Wire, type ${P}Row${
        inputSchemas.length > 0
          ? `, ${mutations
              .map((o) => `${P}${pascal(mutationName(o))}Input`)
              .filter((n) => inputSchemas.some((s) => s.includes(`type ${n} `)))
              .map((n) => `type ${n}`)
              .join(", ")}`
          : ""
      } } from "../schemas.generated";\n\n/** \`${list.key}\` with the list conventions. */\nexport async function list${P}(\n  session: SessionData,\n  query: Record<string, string | number>,\n): Promise<Result<{ rows: ${P}Row[]; total: number }, ApiError>> {\n  const result = await tenshi().request({\n    path: ${JSON.stringify(list.path)},\n    accessToken: session.at,\n    query,\n    schema: listEnvelope(${M}Wire),\n  });\n  if (!result.ok) return result;\n  return {\n    ok: true,\n    value: { rows: result.value.data, total: result.value.pagination?.total ?? result.value.data.length },\n  };\n}\n${dalFns.length > 0 ? `\n${dalFns.join("\n\n")}\n` : ""}`,
    },
    {
      path: `${dir}/nav.generated.ts`,
      overwrite: true,
      content: `${HEADER}import type { NavEntry } from "@/lib/session";\n\nexport const ${M}Nav: NavEntry[] = [\n  {\n    id: "${spec.area}.${spec.module}",\n    area: "${spec.area}",\n    labelKey: "${spec.module}.nav.title",\n    icon: "${spec.icon ?? "scroll"}",\n    href: "${base}",\n    module: "${spec.module}",\n    requires: { anyOf: ${JSON.stringify(listPermission)} },\n    order: 50,\n    mobile: "more",\n  },\n];\n`,
    },
    {
      path: `${dir}/components/${spec.module}-table.generated.tsx`,
      overwrite: true,
      content: `${HEADER}"use client";\n\nimport { Inbox${canCreate ? ", Plus" : ""} } from "lucide-react";\n${canCreate || detailOn ? 'import Link from "next/link";\n' : ""}import { ${needsFormat ? "useFormatter, " : ""}useTranslations } from "next-intl";\nimport { ${spec.protectedWhen === undefined ? "" : "Badge, "}${canCreate ? "Button, " : ""}${detailOn ? "DropdownMenuItem, " : ""}DataTable, type DataColumn } from "@/components/ui";\nimport type { TableState } from "@/lib/table";\nimport { ${U}_TABLE, type ${P}Row } from "../schemas.generated";\n\n/** The ${spec.module} list with the standard table. */\nexport function ${P}Table({\n  rows,\n  total,\n  state,\n  error,${canKeys.length > 0 ? "\n  can," : ""}\n}: {\n  rows: readonly ${P}Row[];\n  total: number;\n  state: TableState;\n  error?: boolean;${canKeys.length > 0 ? `\n  can: ${tableCanType};` : ""}\n}) {\n  const t = useTranslations("${spec.module}");\n${needsFormat ? "  const format = useFormatter();\n" : ""}  const columns: DataColumn<${P}Row>[] = [\n${tableColumns}\n  ];\n  return (\n    <DataTable\n      label={t("title")}\n      rows={rows}\n      total={total}\n      state={state}\n      spec={${U}_TABLE}\n      rowId={(row) => String(row.${idField})}\n      rowLabel={(row) => String(row.${idField})}\n      columns={columns}\n      filters={[]}\n      searchPlaceholder={t("search")}\n      error={error}${tableExtras === "" ? "" : `\n${tableExtras}`}\n      empty={{ icon: Inbox, title: t("empty.title"), description: t("empty.body") }}\n    />\n  );\n}\n`,
    },
    {
      path: `${dir}/pages.generated.tsx`,
      overwrite: true,
      content: `${HEADER}import { getTranslations } from "next-intl/server";\nimport { PageHeader } from "@/components/ui";\n${canKeys.length > 0 ? 'import { can } from "@/lib/session";\n' : ""}import { parseTableState, toBackendQuery, type SearchParams } from "@/lib/table";\nimport { NoAccess, openPage, pageCrumbs } from "@/features/home";\nimport { list${P} } from "./dal/${spec.module}.generated";\nimport { ${P}Table } from "./components/${spec.module}-table.generated";\nimport { ${U}_TABLE } from "./schemas.generated";\n\n/** \`${base}\`: the ${spec.module} list. */\nexport async function ${P}Page({ searchParams }: { searchParams: Promise<SearchParams> }) {\n  const access = await openPage("${base}");\n  if (access === null) return <NoAccess />;\n  const t = await getTranslations("${spec.module}");\n  const state = parseTableState(await searchParams, ${U}_TABLE);\n  const list = await list${P}(access.session, toBackendQuery(state));\n  return (\n    <>\n      <PageHeader\n        title={t("title")}\n        description={t("description")}\n        crumbs={await pageCrumbs("${base}")}\n      />\n      <${P}Table\n        rows={list.ok ? list.value.rows : []}\n        total={list.ok ? list.value.total : 0}\n        state={state}\n        error={!list.ok}${canKeys.length > 0 ? `\n        can={${listCan}}` : ""}\n      />\n    </>\n  );\n}\n`,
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
    { path: `${dir}/messages/en.json`, overwrite: false, content: messages("en") },
    { path: `${dir}/messages/es.json`, overwrite: false, content: messages("es") },
  ];
  if (actionFns.length > 0) {
    files.push({
      path: `${dir}/actions.generated.ts`,
      overwrite: true,
      content: `${HEADER}"use server";\n\nimport { revalidatePath } from "next/cache";\nimport { can } from "@/lib/session";\nimport { requireContext } from "@/features/auth/server";\n${actionsExtraImports}import { ${[...new Set(mutations.map((o) => `${mutationName(o)}${P}`))].join(", ")} } from "./dal/${spec.module}.generated";\n${inputSchemas.length > 0 ? `import { ${[...inputSchemas.map((s) => /export const (\w+)/.exec(s)?.[1] ?? "")].join(", ")} } from "./schemas.generated";\n` : ""}\n${actionsPrelude}\n\n${actionFns.join("\n\n")}\n${formActionsText}`,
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
  return lines.join("\n").replace(/(export const allNav = \[[^\]]*?)[,\s]*\];/, `$1, ...${name}];`);
}

/** Adds the message loaders of the feature to `src/messages/features.ts` (idempotent). */
export function registerMessages(text: string, module: string): string {
  if (text.includes(`features/${module}/messages`)) return text;
  const add = (lang: "en" | "es", source: string) =>
    source.replace(
      new RegExp(`(  ${lang}: \\[\\n[\\s\\S]*?)(\\n  \\],)`),
      `$1\n    async () => (await import("../features/${module}/messages/${lang}.json")).default,$2`,
    );
  return add("es", add("en", text));
}

const KINDS: readonly FeatureKind[] = ["read-only", "detail", "dashboard", "crud", "wizard"];

const csv = (text: string): string[] =>
  text
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s !== "");

/** Keys of a feature's messages file whose Spanish text is still the English copy (`help.*`, `examples.*`). */
export function untranslatedKeys(json: string): string[] {
  const root = Object.values(JSON.parse(json) as Record<string, Record<string, unknown>>)[0] ?? {};
  const keys: string[] = [];
  for (const group of ["help", "examples"]) {
    const block = root[group];
    if (typeof block === "object" && block !== null)
      keys.push(...Object.keys(block).map((k) => `${group}.${k}`));
  }
  return keys;
}

/** `generate feature <module> [--kind= --area= --icon= --spec=file --dry-run --defaults]`. */
export async function runGenerate(argv: readonly string[], io: CliIo): Promise<number> {
  const [what, module, ...rest] = argv;
  if (what !== "feature" || module === undefined) {
    io.err("Usage: generate feature <module> [--kind= --area= --spec=<file> --dry-run]");
    return 2;
  }
  const args = parseArgs(rest);
  const raw = io.files.read(io.files.join(io.cwd, "contract", "openapi.json"));
  if (raw === null) {
    io.err("contract/openapi.json is missing: run `contract sync` first.");
    return 1;
  }
  const doc = JSON.parse(raw) as OpenApiDoc;
  const specFile = typeof args.flags.spec === "string" ? args.flags.spec : null;
  let spec: FeatureSpec;
  if (specFile !== null) {
    const text = io.files.read(io.files.join(io.cwd, specFile));
    if (text === null) {
      io.err(`Spec file not found: ${specFile}`);
      return 1;
    }
    spec = JSON.parse(text) as FeatureSpec;
  } else {
    let kind = typeof args.flags.kind === "string" ? args.flags.kind : "";
    let area = typeof args.flags.area === "string" ? args.flags.area : "";
    let operations: string[] = [];
    let columns: string[] = [];
    const ops = operationsOf(doc, module);
    if (ops.length === 0) {
      io.err(`No operation has the tag "${module}" in contract/openapi.json.`);
      return 1;
    }
    if (io.ask !== undefined && args.flags.yes === undefined && args.flags.defaults === undefined) {
      const rolesText = io.files.read(io.files.join(io.cwd, ".tenshi-frontend", "roles.json"));
      const roles = rolesText === null ? null : (JSON.parse(rolesText) as RolesFile);
      const report =
        roles === null ? null : roleReport(ops.map((o) => o.permission).filter(Boolean), roles);
      io.out("Operations of the module (permission) [roles that hold it]:");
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
      if (area === "") area = (await io.ask("Area (app/org/platform) [platform]: ")).trim();
      columns = csv(await io.ask("Columns of the list, comma separated [first five]: "));
    }
    kind = kind === "" ? "read-only" : kind;
    area = area === "" ? "platform" : area;
    if (!KINDS.includes(kind as FeatureKind) || !["app", "org", "platform"].includes(area)) {
      io.err("Invalid --kind or --area.");
      return 2;
    }
    spec = {
      module,
      kind: kind as FeatureKind,
      area: area as Area,
      ...(operations.length > 0 ? { operations } : {}),
      ...(columns.length > 0 ? { list: { columns } } : {}),
    };
  }
  let plan: PlannedFile[];
  try {
    plan = planFeature(doc, spec);
  } catch (error) {
    io.err(error instanceof Error ? error.message : "Could not plan the feature.");
    return 1;
  }
  const specPath = `.tenshi-frontend/specs/${spec.module}.json`;
  const specText = JSON.stringify(spec, null, 2) + "\n";
  const dry = args.flags["dry-run"] === true;
  for (const file of [...plan, { path: specPath, content: specText, overwrite: true }]) {
    const full = io.files.join(io.cwd, file.path);
    const exists = io.files.exists(full);
    const action = exists && !file.overwrite ? "skip (exists)" : exists ? "overwrite" : "create";
    io.out(`${dry ? "[dry-run] " : ""}${action}  ${file.path}`);
    if (!dry && !(exists && !file.overwrite)) io.files.write(full, file.content);
    if (file.path.endsWith("/messages/es.json") && !(exists && !file.overwrite)) {
      const keys = untranslatedKeys(file.content);
      if (keys.length > 0)
        io.out(`  translate by hand in ${file.path} (copied from English): ${keys.join(", ")}`);
    }
  }
  const registrations: [string, (text: string, m: string) => string][] = [
    ["src/features/navigation.ts", registerNav],
    ["src/messages/features.ts", registerMessages],
  ];
  for (const [path, apply] of registrations) {
    const full = io.files.join(io.cwd, path);
    const before = io.files.read(full);
    if (before === null) continue;
    const after = apply(before, spec.module);
    if (after === before) continue;
    io.out(`${dry ? "[dry-run] " : ""}register  ${path}`);
    if (!dry) io.files.write(full, after);
  }
  return 0;
}
