/**
 * A small validator of JSON against the schemas of `contract/openapi.json` (OpenAPI 3.1).
 *
 * It exists to catch what a mock cannot: the real backend answering `1` where the contract says `boolean`, a missing
 * required field, a value outside an enum, a string where a number was promised. It checks types, `required`,
 * `properties`, `items`, `enum`, `const`, `$ref`, `allOf`, `anyOf` and `oneOf` (and `nullable` of 3.0). It does not check
 * formats, patterns, lengths, or extra properties: those are not what breaks a screen.
 */

type Json = Record<string, unknown>;

export interface Violation {
  path: string;
  message: string;
}

export interface OpenApi {
  paths: Record<string, Record<string, Json>>;
  components?: { schemas?: Record<string, Json> };
}

const isObject = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The type name of a JSON value, as the schemas spell it. */
function typeOf(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "number";
  return typeof value;
}

function matchesType(expected: string, value: unknown): boolean {
  const actual = typeOf(value);
  if (expected === "number") return actual === "number" || actual === "integer";
  return expected === actual;
}

function resolve(spec: OpenApi, schema: Json): Json {
  const ref = schema.$ref;
  if (typeof ref !== "string") return schema;
  const prefix = "#/components/schemas/";
  const found = ref.startsWith(prefix)
    ? spec.components?.schemas?.[ref.slice(prefix.length)]
    : undefined;
  if (found === undefined) throw new Error(`The contract has no schema for ${ref}`);
  return resolve(spec, found);
}

function validateType(schema: Json, value: unknown, path: string): Violation[] {
  const declared = schema.type;
  if (declared === undefined) return [];
  const types = (Array.isArray(declared) ? declared : [declared]).filter(
    (item): item is string => typeof item === "string",
  );
  if (types.length === 0) return [];
  if (value === null && schema.nullable === true) return [];
  if (types.some((type) => matchesType(type, value))) return [];
  const shown =
    typeof value === "object" ? typeOf(value) : `${typeOf(value)} ${JSON.stringify(value)}`;
  return [{ path, message: `expected ${types.join(" | ")}, got ${shown}` }];
}

function validateObject(spec: OpenApi, schema: Json, value: Json, path: string): Violation[] {
  const found: Violation[] = [];
  const required = Array.isArray(schema.required) ? schema.required : [];
  for (const key of required) {
    if (typeof key === "string" && !(key in value))
      found.push({ path: `${path}.${key}`, message: "required, and missing" });
  }
  const properties = isObject(schema.properties) ? schema.properties : {};
  for (const [key, child] of Object.entries(properties)) {
    if (key in value && isObject(child))
      found.push(...validate(spec, child, value[key], `${path}.${key}`));
  }
  if (isObject(schema.additionalProperties)) {
    for (const [key, item] of Object.entries(value)) {
      if (!(key in properties))
        found.push(...validate(spec, schema.additionalProperties, item, `${path}.${key}`));
    }
  }
  return found;
}

/** What is wrong with `value` against `schema` (an empty list: nothing). `path` names the place in messages. */
export function validate(spec: OpenApi, schema: Json, value: unknown, path = "$"): Violation[] {
  const own = resolve(spec, schema);
  // `nullable: true` (OpenAPI 3.0) says null is welcome, even when the enum next to it does not list it
  if (value === null && own.nullable === true) return [];
  const found: Violation[] = [...validateType(own, value, path)];
  if (found.length > 0) return found;

  if (Array.isArray(own.enum) && !own.enum.some((item) => item === value))
    found.push({
      path,
      message: `${JSON.stringify(value)} is not one of ${JSON.stringify(own.enum)}`,
    });
  if ("const" in own && own.const !== value)
    found.push({ path, message: `expected ${JSON.stringify(own.const)}` });

  if (Array.isArray(own.allOf)) {
    for (const part of own.allOf)
      if (isObject(part)) found.push(...validate(spec, part, value, path));
  }
  for (const key of ["anyOf", "oneOf"] as const) {
    const options = own[key];
    if (!Array.isArray(options) || options.length === 0) continue;
    const attempts = options.filter(isObject).map((option) => validate(spec, option, value, path));
    if (!attempts.some((attempt) => attempt.length === 0)) {
      // The closest option is the one with the fewest problems: its messages say what to fix
      const closest = attempts.reduce((best, attempt) =>
        attempt.length < best.length ? attempt : best,
      );
      found.push({ path, message: `matches no option of ${key}` }, ...closest);
    }
  }

  if (Array.isArray(value)) {
    if (isObject(own.items)) {
      const items = own.items;
      value.forEach((item, index) => {
        found.push(...validate(spec, items, item, `${path}[${index}]`));
      });
    }
  } else if (isObject(value)) {
    found.push(...validateObject(spec, own, value, path));
  }
  return found;
}

/** The schema of the JSON that `method path` answers with `status`, from the contract. */
export function responseSchema(spec: OpenApi, path: string, method: string, status: number): Json {
  const operation = spec.paths[path]?.[method.toLowerCase()];
  if (operation === undefined)
    throw new Error(`The contract has no ${method.toUpperCase()} ${path}`);
  const responses = operation.responses;
  const response = isObject(responses) ? responses[String(status)] : undefined;
  const content = isObject(response) ? response.content : undefined;
  const json = isObject(content) ? content["application/json"] : undefined;
  const schema = isObject(json) ? json.schema : undefined;
  if (!isObject(schema))
    throw new Error(
      `The contract has no JSON answer ${status} for ${method.toUpperCase()} ${path}`,
    );
  return schema;
}

/** Throws one error that lists every problem (at most twelve), or returns when the body fits the contract. */
export function assertMatchesContract(
  spec: OpenApi,
  where: { path: string; method?: string; status?: number },
  body: unknown,
): void {
  const method = where.method ?? "get";
  const status = where.status ?? 200;
  const problems = validate(spec, responseSchema(spec, where.path, method, status), body);
  if (problems.length === 0) return;
  const lines = problems.slice(0, 12).map((item) => `  ${item.path}: ${item.message}`);
  throw new Error(
    `${method.toUpperCase()} ${where.path} (${status}) does not match the contract:\n${lines.join("\n")}`,
  );
}
