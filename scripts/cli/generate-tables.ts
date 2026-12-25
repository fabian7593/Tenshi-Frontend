import type { OpenApiDoc, SchemaObject, SchemaProp } from "./generate";

/**
 * What the generator reads about the TABLES of the backend: a module of the contract (a tag) may hold several, each table
 * is one screen, and a table may point to another one (`x-relation`).
 */

/** The same name however it is written: `BarberService`, `barber_service`, `barber-service` and `barberservice`. */
export const plain = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]/g, "");

const kebab = (name: string): string =>
  name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/_/g, "-")
    .toLowerCase();

/** The first part of a path: `/barberservice/get_all` is the table `barberservice`. */
export const tableOfPath = (path: string): string => path.split("/")[1] ?? "";

/** The schema of the rows a list answers (`Appointment`). */
export function rowSchemaOf(op: OpenApiDoc["paths"][string][string] | undefined): string | null {
  const schema = op?.responses?.["200"]?.content?.["application/json"]?.schema as
    { properties?: { data?: { items?: { $ref?: string } } } } | undefined;
  return schema?.properties?.data?.items?.$ref?.split("/").pop() ?? null;
}

export interface FeatureTarget {
  /** Name of the feature: its folder, its route and its texts. */
  module: string;
  /** The tag of the contract, when the feature is one table of a module that has more. */
  tag?: string;
}

/**
 * The list of the platform a field takes its options from (`x-list`: "PET_KIND"), or null. A name that is not one is left out:
 * the field stays a text.
 */
export function listOf(prop: SchemaProp | undefined): string | null {
  const type = prop?.["x-list"];
  return type !== undefined && /^[\w.-]{1,100}$/.test(type) ? type : null;
}

interface Table {
  name: string;
  tag: string;
}

/** Every table with a list (`GET /<table>/get_all`), named as its rows are: `barber-service`. */
function tablesOf(doc: OpenApiDoc): Table[] {
  return Object.entries(doc.paths).flatMap(([path, item]) => {
    const tag = item.get?.tags?.[0];
    if (tag === undefined || !/^\/[^/]+\/get_all$/.test(path)) return [];
    const table = tableOfPath(path);
    const row = rowSchemaOf(item.get);
    return [{ name: row !== null && plain(row) === plain(table) ? kebab(row) : kebab(table), tag }];
  });
}

/**
 * Where the screen of a table goes when nobody said it. The rows of a company or of a person (`x-rows` of the contract) are the
 * daily work of who uses the product: the work area. The rest belongs to whoever runs the SaaS: the platform.
 */
export function areaOf(doc: OpenApiDoc, target: FeatureTarget): "app" | "platform" {
  const lists = Object.entries(doc.paths).filter(([path]) => /^\/[^/]+\/get_all$/.test(path));
  const list =
    lists.find(([path]) => plain(tableOfPath(path)) === plain(target.module)) ??
    lists.find(([, item]) => item.get?.tags?.[0] === (target.tag ?? target.module));
  const row = rowSchemaOf(list?.[1].get);
  return row !== null && doc.components?.schemas?.[row]?.["x-rows"] !== undefined
    ? "app"
    : "platform";
}

export interface FoundTargets {
  targets: FeatureTarget[];
  /** Other tables of the same module, which have no screen in `targets`. */
  others: string[];
  /** When nothing has that name: the names that can be asked for. */
  known: string[];
}

/**
 * The features that `generate feature <asked>` writes. A module of one table is one feature with the name of the module; a
 * module of several is one per table, unless one of them is called like the module (that one is the screen, and the others
 * can be asked for by their name).
 */
export function targetsOf(doc: OpenApiDoc, asked: string): FoundTargets {
  const tables = tablesOf(doc);
  const tags = new Set(
    Object.values(doc.paths).flatMap((item) => Object.values(item).flatMap((op) => op.tags ?? [])),
  );
  const ofTag = tables.filter((table) => table.tag === asked);
  const same = ofTag.find((table) => plain(table.name) === plain(asked));
  if (ofTag.length > 1 && same === undefined)
    return {
      targets: ofTag.map((table) => ({ module: table.name, tag: table.tag })),
      others: [],
      known: [],
    };
  if (tags.has(asked))
    return {
      targets: [{ module: asked }],
      others: ofTag.filter((table) => table !== same).map((table) => table.name),
      known: [],
    };
  const table = tables.find((item) => plain(item.name) === plain(asked));
  if (table !== undefined)
    return { targets: [{ module: table.name, tag: table.tag }], others: [], known: [] };
  const known = [
    ...new Set([...tables.map((item) => item.tag), ...tables.map((item) => item.name)]),
  ];
  return { targets: [], others: [], known: known.sort((a, b) => a.localeCompare(b)) };
}

/** A foreign key of the row, and where the rows it points to come from. */
export interface RelationPlan {
  field: string;
  list: string;
  get: string | null;
  permission: string;
  /** The field that names a row of that table. */
  label: string;
}

/** The fields a person knows a row by, the best one first. */
const NAMES = ["name", "title", "label", "full_name", "display_name", "subject", "email", "code"];
const NOT_A_NAME = /(^|_)(id|url|token|password|hash)$/;

function nameFieldOf(schema: SchemaObject | undefined): string | null {
  const texts = Object.entries(schema?.properties ?? {})
    .filter(([field, prop]) => {
      const types = Array.isArray(prop.type) ? prop.type : [prop.type];
      return types.includes("string") && prop.format === undefined && !NOT_A_NAME.test(field);
    })
    .map(([field]) => field);
  return NAMES.find((name) => texts.includes(name)) ?? texts[0] ?? null;
}

/**
 * The relations of `props`. One whose table has no list in the contract, or nothing a person could read, is left out: the
 * field stays a number.
 */
export function relationsOf(
  doc: OpenApiDoc,
  props: Readonly<Record<string, SchemaProp>>,
  labels: Readonly<Record<string, string>> = {},
): Record<string, RelationPlan> {
  const found: Record<string, RelationPlan> = {};
  for (const [field, prop] of Object.entries(props)) {
    const target = prop["x-relation"];
    if (target === undefined) continue;
    const list = Object.entries(doc.paths).find(
      ([path, item]) => path.endsWith("/get_all") && rowSchemaOf(item.get) === target,
    );
    const label = labels[field] ?? nameFieldOf(doc.components?.schemas?.[target]);
    const permission = list?.[1].get?.["x-permission"] ?? "";
    if (list === undefined || label === null || permission === "") continue;
    const one = list[0].replace(/get_all$/, "get");
    found[field] = {
      field,
      list: list[0],
      get: doc.paths[one]?.get === undefined ? null : one,
      permission,
      label,
    };
  }
  return found;
}
