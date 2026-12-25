import { describe, expect, it } from "vitest";
import { planFeature, type FeatureSpec, type OpenApiDoc } from "./generate";
import { listOf } from "./generate-tables";

/** A table with every field that has options: a list of the platform (required and optional), a fixed list, a day and a moment. */
const pet = {
  name: { type: "string", maxLength: 100 },
  kind: {
    type: "string",
    maxLength: 100,
    "x-list": "PET_KIND",
    description: "What animal it is. The person who runs the platform decides the options.",
    example: "Dog",
  },
  origin_code: { type: ["string", "null"], maxLength: 100, "x-list": "PET_ORIGIN" },
  state: { type: "string", enum: ["healthy", "in_treatment"] },
  birthday: { type: ["string", "null"], format: "date" },
  next_visit: { type: ["string", "null"], format: "date-time" },
  size: { type: "string", enum: ["small", "very_big"] },
};
const row = (schema: object, parameters: string[] = []) => ({
  tags: ["pets"],
  "x-permission": "pet.get_all",
  parameters: parameters.map((name) => ({ name, in: "query" })),
  responses: { "200": { content: { "application/json": { schema } } } },
});
const write = (permission: string, required: string[], parameters: { name: string }[] = []) => ({
  tags: ["pets"],
  "x-permission": permission,
  parameters,
  requestBody: {
    content: {
      "application/json": {
        schema: { allOf: [{ $ref: "#/components/schemas/PetInput" }, { required }] },
      },
    },
  },
});
const docWith = (filters: string[]): OpenApiDoc => ({
  paths: {
    "/pet/get_all": {
      get: row({ properties: { data: { items: { $ref: "#/components/schemas/Pet" } } } }, [
        "page",
        "size",
        ...filters,
      ]),
    },
    "/pet/get": { get: { tags: ["pets"], "x-permission": "pet.get_by_id" } },
    "/pet/add": { post: write("pet.create", ["name", "kind", "state"]) },
    "/pet/edit": { put: write("pet.update", ["name", "kind"], [{ name: "id" }]) },
  },
  components: {
    schemas: {
      Pet: { "x-title-plural": "Pets", properties: { id: { type: "integer" }, ...pet } },
      PetInput: { properties: pet },
    },
  },
});
const spec: FeatureSpec = { module: "pet", tag: "pets", kind: "crud", area: "org" };
const plan = (filters: string[] = ["kind", "origin_code"], more: Partial<FeatureSpec> = {}) => {
  const files = planFeature(docWith(filters), { ...spec, ...more });
  return (suffix: string) => files.find((file) => file.path.endsWith(suffix))?.content ?? "";
};
const squeeze = (text: string) => text.replace(/\s+/g, " ");

describe("a field whose options the platform edits (x-list)", () => {
  const content = plan();
  const form = squeeze(content("pet-form.generated.tsx"));
  const table = squeeze(content("pet-table.generated.tsx"));
  const pages = squeeze(content("crud-pages.generated.tsx"));
  const en = (
    JSON.parse(content("messages/en.json")) as { pet: Record<string, Record<string, string>> }
  ).pet;

  it("is chosen by its name: required, or with an empty option when it may stay empty", () => {
    expect(form).toContain(
      '<ListSelect {...control} name="kind" label={t("fields.kind")} value={kind} onValueChange={setKind} list={lists.kind} />',
    );
    expect(form).toContain(
      '<ListSelect {...control} name="origin_code" label={t("fields.origin_code")} value={originCode} onValueChange={setOriginCode} list={lists.origin_code} optional />',
    );
    const schemas = content("schemas.generated.ts");
    expect(schemas).toContain('kind: z.string().trim().min(1, "required").max(100, "tooLong"),');
    expect(schemas).toContain('origin_code: z.string().max(100, "tooLong").nullish(),');
    // An empty one is saved as "nothing", never as an empty code
    expect(content("actions.generated.ts")).toContain(
      'origin_code: textOf(formData.get("origin_code")) === "" ? null :',
    );
  });

  it("has its label and its (i) in the messages, like the other fields", () => {
    expect(en.fields).toMatchObject({ kind: "Kind", origin_code: "Origin" });
    expect(en.help?.kind).toContain("What animal it is.");
    expect(en.examples?.kind).toBe("Dog");
    expect(form).toContain('help={t("help.kind")} example={t("examples.kind")}');
    // Its values are not words of the code: they are not in the messages
    expect(Object.keys(en.values ?? {})).toEqual(["state", "size"]);
  });

  it("asks the backend only for the lists of the table, with what the record already has", () => {
    expect(squeeze(content("dal/pet.generated.ts"))).toContain(
      'export const PET_LISTS = { "kind": "PET_KIND", "origin_code": "PET_ORIGIN" } as const satisfies ListSources;',
    );
    expect(pages).toContain("lists={await fieldLists(access, PET_LISTS)}");
    // The option a record has stays in its form even if it was removed from the list
    expect(pages).toContain("lists={await fieldLists(access, PET_LISTS, [found.value])}");
  });

  it("shows the name in the list, the detail and the filter, never the code", () => {
    expect(table).toContain('cell: (row) => (nameIn(lists.kind, row.kind)) || "—",');
    expect(table).not.toContain('sortKey: "kind"');
    expect(table).toContain("options: filterOptions(lists.kind, state.filters.kind)");
    expect(pages).toContain('{ name: "kind", value: nameIn(lists.kind, row.kind)');
    expect(squeeze(content("/pages.generated.tsx"))).toContain(
      "const lists = await fieldLists(access, PET_LISTS, [...(list.ok ? list.value.rows : []), state.filters]);",
    );
  });

  it("filters only by what the backend filters by, and a fixed list too", () => {
    expect(content("schemas.generated.ts")).toContain('filters: ["kind","origin_code"]');
    const both = plan(["state", "kind"]);
    expect(both("schemas.generated.ts")).toContain('filters: ["kind","state"]');
    expect(squeeze(both("pet-table.generated.tsx"))).toContain(
      '["healthy","in_treatment"].map((value) => ({ value, label: valueText("state", value) }))',
    );
    const none = plan([]);
    expect(none("schemas.generated.ts")).toContain("filters: [],");
    expect(none("pet-table.generated.tsx")).toContain("filters={[]}");
    expect(none("pet-table.generated.tsx")).not.toContain("DataFilter");
  });

  it("names a filter whose field is not a column of the list", () => {
    const content = plan(["origin_code"], { list: { columns: ["name"] } });
    const texts = JSON.parse(content("messages/en.json")) as {
      pet: { columns: Record<string, string> };
    };
    expect(texts.pet.columns).toEqual({ name: "Name", origin_code: "Origin" });
    expect(content("pet-table.generated.tsx")).not.toContain("nameIn");
  });

  it("never titles a record with a code", () => {
    const content = plan([], { list: { columns: ["kind", "state", "name"] } });
    const pages = content("crud-pages.generated.tsx");
    expect(pages).toContain('const title = row.name ?? t("detailTitle");');
    expect(pages).toContain('const title = row?.name ?? t("detailTitle");');
    expect(content("pet-table.generated.tsx")).toContain("nameIn(lists.kind, row.kind) || String(");
  });

  it("shows the name in a form that cannot change it", () => {
    const doc = docWith([]);
    const { kind, ...rest } = pet;
    const files = planFeature(
      {
        ...doc,
        paths: {
          ...doc.paths,
          "/pet/edit": {
            put: {
              ...write("pet.update", ["name"], [{ name: "id" }]),
              requestBody: {
                content: {
                  "application/json": { schema: { $ref: "#/components/schemas/PetEditInput" } },
                },
              },
            },
          },
        },
        components: {
          schemas: {
            ...doc.components?.schemas,
            PetInput: { properties: { kind, ...rest } },
            PetEditInput: { properties: rest },
          },
        },
      },
      spec,
    );
    const form = files.find((file) => file.path.endsWith("pet-form.generated.tsx"))?.content;
    expect(form).toContain("{(nameIn(lists.kind, row.kind)) ||");
    expect(form).toContain('import { nameIn, type FieldLists } from "@/lib/lists";');
  });

  it("holds a field called like something of the form in a variable of its own", () => {
    expect(form).toContain("const [stateValue, setState] = useState(row?.state ??");
    expect(form).toContain('name="state" value={stateValue} onValueChange={setState}');
  });

  it("ignores a list whose name is not one", () => {
    expect(listOf({ type: "string", "x-list": "PET_KIND" })).toBe("PET_KIND");
    expect(listOf({ type: "string", "x-list": "../secret?x=1" })).toBeNull();
    expect(listOf(undefined)).toBeNull();
  });

  it("changes nothing in a table without lists", () => {
    const files = planFeature(
      {
        paths: { "/pet/get_all": docWith([]).paths["/pet/get_all"] ?? {} },
        components: { schemas: { Pet: { properties: { name: { type: "string" } } } } },
      },
      { ...spec, kind: "read-only" },
    );
    expect(files.map((file) => file.content).join("\n")).not.toMatch(/lists|nameIn|LISTS/);
  });
});

describe("a day is not a moment", () => {
  const content = plan();
  const form = squeeze(content("pet-form.generated.tsx"));

  it("asks for a day in a calendar without a time, and for a moment with one", () => {
    expect(form).toContain('<DatePicker {...control} name="birthday" value={birthday}');
    expect(form).toContain('row?.birthday?.slice(0, 10) ?? ""');
    expect(form).toContain('name="next_visit" value={instantIn(nextVisit, zone)}');
    expect(form).toContain('<DatePicker {...control} kind="datetime-local" value={nextVisit}');
    expect(form).not.toContain("instantIn(birthday");
  });

  it("shows a day with no hour, the same one in every time zone", () => {
    for (const file of ["pet-table.generated.tsx", "crud-pages.generated.tsx"]) {
      const text = squeeze(content(file));
      expect(text).toContain(
        'format.dateTime(new Date(row.birthday), { dateStyle: "medium", timeZone: "UTC" })',
      );
    }
    expect(squeeze(content("crud-pages.generated.tsx"))).toContain(
      'format.dateTime(new Date(row.next_visit), { dateStyle: "medium", timeStyle: "short" })',
    );
  });
});
