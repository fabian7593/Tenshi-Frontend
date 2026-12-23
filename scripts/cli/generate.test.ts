import { describe, expect, it } from "vitest";
import { planFeature, registerMessages, stringControl, registerNav, roleReport } from "./generate";

const doc = {
  paths: {
    "/Thing/get_all": {
      get: {
        tags: ["thing"],
        "x-permission": "thing.get_all",
        responses: {
          "200": {
            content: {
              "application/json": {
                schema: { properties: { data: { items: { $ref: "#/components/schemas/Thing" } } } },
              },
            },
          },
        },
      },
    },
    "/Thing/delete": { delete: { tags: ["thing"], "x-permission": "thing.delete" } },
  },
  components: {
    schemas: {
      Thing: {
        properties: {
          id: { type: "integer" },
          name: { type: "string" },
          note: { type: ["string", "null"] },
        },
      },
    },
  },
};

describe("planFeature", () => {
  it("is deterministic and read-only uses only GET permissions", () => {
    const spec = { module: "thing", kind: "read-only" as const, area: "platform" as const };
    const a = planFeature(doc, spec);
    expect(planFeature(doc, spec)).toEqual(a);
    const nav = a.find((f) => f.path.endsWith("nav.generated.ts"));
    expect(nav?.content).toContain('["thing.get_all"]');
    expect(nav?.content).not.toContain("thing.delete");
    expect(a.find((f) => f.path.endsWith("schemas.generated.ts"))?.content).toContain(
      "z.string().nullish()",
    );
  });

  it("fails when there is no list operation", () => {
    expect(() =>
      planFeature({ paths: {} }, { module: "x", kind: "read-only", area: "app" }),
    ).toThrow();
  });
});

const crudDoc = {
  paths: {
    ...doc.paths,
    "/Thing/get": {
      get: {
        tags: ["thing"],
        "x-permission": "thing.get_by_id",
        parameters: [{ name: "id", in: "query" }],
      },
    },
    "/Thing/add": {
      post: {
        tags: ["thing"],
        "x-permission": "thing.create",
        requestBody: {
          content: {
            "application/json": {
              schema: {
                allOf: [{ $ref: "#/components/schemas/ThingInput" }, { required: ["name"] }],
              },
            },
          },
        },
      },
    },
    "/Thing/edit": {
      put: {
        tags: ["thing"],
        "x-permission": "thing.update",
        parameters: [{ name: "id", in: "query" }],
        requestBody: {
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/ThingInput" } },
          },
        },
      },
    },
  },
  components: {
    schemas: {
      ...doc.components.schemas,
      ThingInput: {
        properties: {
          name: { type: "string", maxLength: 50, title: "Thing name" },
          note: { type: ["string", "null"], maxLength: 500 },
          active: { type: "boolean" },
          status: { type: "string", enum: ["draft", "live"] },
          site_url: { type: ["string", "null"], maxLength: 800 },
          contact_email: { type: ["string", "null"] },
          email_message: { type: "string", maxLength: 100 },
          is_deleted: { type: "boolean" },
        },
      },
    },
  },
};

describe("crud: forms, detail and delete confirmation", () => {
  const spec = { module: "thing", kind: "crud" as const, area: "platform" as const };
  const files = planFeature(crudDoc, spec);
  const content = (suffix: string): string =>
    files.find((f) => f.path.endsWith(suffix))?.content ?? "";

  it("generates the form, the detail pages, the delete dialog and the routes", () => {
    const paths = files.map((f) => f.path);
    for (const wanted of [
      "src/features/thing/components/thing-form.generated.tsx",
      "src/features/thing/components/thing-delete.generated.tsx",
      "src/features/thing/crud-pages.generated.tsx",
      "src/app/(shell)/platform/thing/new/page.tsx",
      "src/app/(shell)/platform/thing/[id]/page.tsx",
      "src/app/(shell)/platform/thing/[id]/edit/page.tsx",
    ])
      expect(paths).toContain(wanted);
    for (const file of files) if (file.overwrite) expect(file.path).toMatch(/\.generated\./);
    expect(planFeature(crudDoc, spec)).toEqual(files);
  });

  it("builds the input schemas from the contract: required from allOf, max length, nullable", () => {
    const schemas = content("schemas.generated.ts");
    expect(schemas).toContain('name: z.string().trim().min(1, "required").max(50, "tooLong")');
    expect(schemas).toContain('note: z.string().max(500, "tooLong").nullish()');
    expect(schemas).toContain("active: z.boolean().nullish()");
    expect(schemas).toContain("export const thingEditInput");
  });

  it("passes the id and the body to edit, and shows backend reasons", () => {
    expect(content("dal/thing.generated.ts")).toContain("query: { id },\n    body,");
    const actions = content("actions.generated.ts");
    expect(actions).toContain('can(access.context, "thing.update")');
    expect(actions).toContain("fieldErrorsOf(parsed.error)");
    expect(actions).toContain("errorViewOf(error)");
    expect(actions).toContain("editThingFormAction");
  });

  it("hides every piece without its permission", () => {
    const detail = content("crud-pages.generated.tsx");
    expect(detail).toContain('can(access.context, "thing.create")');
    expect(detail).toContain('can(access.context, "thing.get_by_id")');
    expect(detail).toContain('can(access.context, "thing.update") ? (');
    expect(detail).toContain('can(access.context, "thing.delete") ? <ThingDeleteButton');
    const list = content("pages.generated.tsx");
    expect(list).toContain('create: can(access.context, "thing.create")');
    expect(content("thing-table.generated.tsx")).toContain("can.create");
  });

  it("asks before deleting, with a destructive button and a loading state", () => {
    const dialog = content("thing-delete.generated.tsx");
    expect(dialog).toContain("<ConfirmDialog");
    expect(dialog).toContain("pending={pending}");
    expect(dialog).toContain("deleteThingAction(id)");
  });

  it("takes the labels of the contract in English, and writes our own sentences in each language", () => {
    const en = JSON.parse(content("messages/en.json")) as {
      thing: { fields: Record<string, string>; delete: { title: string } };
    };
    const es = JSON.parse(content("messages/es.json")) as {
      thing: { fields: Record<string, string>; delete: { title: string } };
    };
    expect(en.thing.fields.name).toBe("Thing name");
    expect(es.thing.fields.name).toBe("Thing name");
    expect(en.thing.delete.title).toBe("Delete this record?");
    expect(es.thing.delete.title).toBe("¿Eliminar este registro?");
    expect(content("messages/pt-BR.json")).toContain("Excluir este registro?");
    expect(content("messages/zh-CN.json")).toContain("要删除此记录吗？");
    expect(content("messages/ja.json")).toContain("このレコードを削除しますか？");
  });

  it("names the screen with the titles of the contract, and only guesses when there is none", () => {
    const titled = (title?: string, plural?: string) => {
      const { Thing, ...others } = crudDoc.components.schemas;
      const schemas = { ...others, Thing: { ...Thing, title, "x-title-plural": plural } };
      const planned = planFeature({ ...crudDoc, components: { schemas } }, spec);
      const file = planned.find((f) => f.path.endsWith("messages/en.json"));
      const { thing } = JSON.parse(file?.content ?? "") as {
        thing: { title: string; description: string; nav: { title: string } };
      };
      return [thing.nav.title, thing.title, thing.description];
    };
    expect(titled("Credit pack", "Credit packs")).toEqual([
      "Credit packs",
      "Credit packs",
      "The credit packs of the platform.",
    ]);
    expect(titled("AI credit rate")).toEqual([
      "AI credit rate",
      "AI credit rate",
      "The AI credit rate of the platform.",
    ]);
    expect(titled()).toEqual(["Thing", "Thing", "The thing of the platform."]);
  });

  it("writes only the languages it is asked for", () => {
    const paths = planFeature(crudDoc, spec, ["en", "ja"])
      .map((f) => f.path)
      .filter((path) => path.includes("/messages/"));
    expect(paths).toEqual([
      "src/features/thing/messages/en.json",
      "src/features/thing/messages/ja.json",
    ]);
  });

  it("tests the generated input schemas", () => {
    const test = content("thing.generated.test.ts");
    expect(test).toContain("thingAddInput.safeParse(input)");
    expect(test).toContain("thingEditInput.safeParse(input)");
  });

  it("chooses the control by the contract: one line up to 255, url, email, enum", () => {
    expect(stringControl("note", { maxLength: 255 }).kind).toBe("text");
    expect(stringControl("note", {}).kind).toBe("text");
    expect(stringControl("note", { maxLength: 256 }).kind).toBe("textarea");
    expect(stringControl("action_url", { maxLength: 800 })).toEqual({
      kind: "text",
      inputType: "url",
    });
    expect(stringControl("url", {}).inputType).toBe("url");
    expect(stringControl("email", {}).inputType).toBe("email");
    expect(stringControl("contact_email", {}).inputType).toBe("email");
    expect(stringControl("email_message", {}).inputType).toBeUndefined();
    expect(stringControl("email_template", {}).inputType).toBeUndefined();
    expect(stringControl("status", { enum: ["a", "b"] })).toEqual({
      kind: "select",
      options: ["a", "b"],
    });
    const form = content("thing-form.generated.tsx");
    expect(form).toContain('name="site_url" type="url"');
    expect(form).toContain('name="contact_email" type="email"');
    expect(form).not.toMatch(/name="email_message" type=/);
    expect(form).toContain("<Select");
    expect(form).toContain('options={["draft","live"]');
  });

  it("orders the form: required first, then the order of the contract", () => {
    const form = content("thing-form.generated.tsx");
    const at = (name: string): number => form.search(new RegExp(`name="${name}"`));
    // required: name, email_message?  Only `name` is required (allOf); the rest follow the contract order
    expect(at("name")).toBeLessThan(at("note"));
    expect(at("note")).toBeLessThan(at("site_url"));
    expect(at("site_url")).toBeLessThan(at("contact_email"));
    expect(at("contact_email")).toBeLessThan(at("email_message"));
  });

  it("gives the tab a title and shows an empty value as a dash", () => {
    const pages = content("crud-pages.generated.tsx");
    expect(pages).toContain("export async function ThingTabTitle");
    expect(pages).toContain('t("emptyValue")');
    expect(pages).toContain("—");
    const routes = files.filter((f) => f.path.endsWith("/page.tsx") && f.path.includes("thing/"));
    for (const route of routes.filter((r) => !r.path.endsWith("thing/page.tsx")))
      expect(route.content).toContain("generateMetadata");
    const en = JSON.parse(content("messages/en.json")) as { thing: { emptyValue: string } };
    expect(en.thing.emptyValue).toBe("Empty");
  });

  it("a detail screen has the detail page and no forms", () => {
    const detailOnly = planFeature(crudDoc, { ...spec, kind: "detail" });
    const paths = detailOnly.map((f) => f.path);
    expect(paths).toContain("src/app/(shell)/platform/thing/[id]/page.tsx");
    expect(paths).not.toContain("src/app/(shell)/platform/thing/new/page.tsx");
    expect(paths.some((p) => p.endsWith("form.generated.tsx"))).toBe(false);
  });

  it("without get the screen has the create form and no detail", () => {
    const rest = Object.fromEntries(
      Object.entries(crudDoc.paths).filter(([path]) => path !== "/Thing/get"),
    ) as typeof crudDoc.paths;
    const noGet = planFeature({ ...crudDoc, paths: rest }, spec).map((f) => f.path);
    expect(noGet).toContain("src/app/(shell)/platform/thing/new/page.tsx");
    expect(noGet).not.toContain("src/app/(shell)/platform/thing/[id]/edit/page.tsx");
  });
});

describe("generated files", () => {
  const spec = { module: "thing", kind: "crud" as const, area: "platform" as const };
  const paths = planFeature(doc, spec).map((f) => f.path);

  it("plans the page, table, route, test and actions, and only overwrites generated files", () => {
    expect(paths).toContain("src/features/thing/pages.generated.tsx");
    expect(paths).toContain("src/features/thing/components/thing-table.generated.tsx");
    expect(paths).toContain("src/app/(shell)/platform/thing/page.tsx");
    expect(paths).toContain("src/features/thing/actions.generated.ts");
    for (const file of planFeature(doc, spec))
      if (file.overwrite) expect(file.path).toMatch(/\.generated\./);
  });

  it("checks the permission in every action", () => {
    const actions = planFeature(doc, spec).find((f) => f.path.endsWith("actions.generated.ts"));
    expect(actions?.content).toContain('can(access.context, "thing.delete")');
  });

  it("registers a feature once", () => {
    const nav = 'import { a } from "./a/nav";\n\nexport const allNav = [...aNav];\n';
    const once = registerNav(nav, "thing");
    expect(once).toContain("...thingNav]");
    expect(registerNav(once, "thing")).toBe(once);
    const msgs = "  en: [\n    x,\n  ],\n  es: [\n    y,\n  ],\n";
    const done = registerMessages(msgs, "thing");
    expect(done).toContain("thing/messages/en.json");
    expect(done).toContain("thing/messages/es.json");
    expect(registerMessages(done, "thing")).toBe(done);
  });

  it("registers the texts in every language, also in one that was turned on later", () => {
    const loaders = '  en: [\n    x,\n  ],\n  "pt-BR": [\n    y,\n  ],\n  ja: [\n    z,\n  ],\n';
    const some = registerMessages(loaders, "thing", ["en", "pt-BR"]);
    expect(some).toContain(
      '    y,\n    async () => (await import("../features/thing/messages/pt-BR.json")).default,\n  ],',
    );
    expect(some).not.toContain("ja.json");
    const all = registerMessages(some, "thing");
    expect(all).toContain("z,\n    async () => (await import");
    expect(all.match(/pt-BR\.json/g)).toHaveLength(1);
  });

  it("registers in an array that prettier wrapped, and refuses an untyped list", () => {
    const wrapped = "export const allNav = [\n  ...aNav,\n  ...bNav,\n];\n";
    expect(registerNav(wrapped, "thing")).toContain("  ...bNav,\n  ...thingNav,\n];");
    const untyped = {
      paths: {
        "/X/get_all": {
          get: {
            tags: ["x"],
            "x-permission": "x.get_all",
            responses: { "200": { content: { "application/json": { schema: {} } } } },
          },
        },
      },
    };
    expect(() => planFeature(untyped, { module: "x", kind: "read-only", area: "app" })).toThrow(
      /untyped/,
    );
  });

  it("reports which roles hold a permission and which lack one", () => {
    const report = roleReport(["a", "b"], {
      roles: [
        { name: "admin", permissions: ["a", "b"] },
        { name: "viewer", permissions: ["a"] },
      ],
    });
    expect(report.holders.b).toEqual(["admin"]);
    expect(report.lacking.viewer).toEqual(["b"]);
  });
});

describe("field help and read-only fields when editing", () => {
  const helpDoc = {
    paths: crudDoc.paths,
    components: {
      schemas: {
        Thing: {
          properties: {
            id: { type: "integer" },
            name: { type: "string" },
            code: {
              type: "string",
              description:
                "Unique key of the thing, used by the system and by every integration that refers to it.",
              example: "WELCOME",
            },
            kind: { type: "string", description: "Kind of thing.", example: "<kind>" },
          },
        },
        ThingInput: {
          properties: {
            name: { type: "string", maxLength: 50, description: "Name", title: "Thing name" },
            code: {
              type: "string",
              maxLength: 50,
              description:
                "Unique key of the thing, used by the system and by every integration that refers to it.",
              example: "WELCOME",
            },
            kind: {
              type: "string",
              maxLength: 50,
              description: "Kind of thing.",
              example: "<kind>",
            },
          },
        },
        ThingCreateInput: {
          properties: {
            name: { type: "string", maxLength: 50 },
            code: {
              type: "string",
              maxLength: 50,
              description:
                "Unique key of the thing, used by the system and by every integration that refers to it.",
              example: "WELCOME",
            },
          },
        },
      },
    },
  };
  // Create accepts `code`; edit (ThingEditInput) does not.
  const editInput = { properties: { name: { type: "string", maxLength: 50 } } };
  const paths = {
    ...helpDoc.paths,
    "/Thing/add": {
      post: {
        ...crudDoc.paths["/Thing/add"].post,
        requestBody: {
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/ThingCreateInput" } },
          },
        },
      },
    },
    "/Thing/edit": {
      put: {
        ...crudDoc.paths["/Thing/edit"].put,
        requestBody: {
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/ThingEditInput" } },
          },
        },
      },
    },
  };
  const files = planFeature(
    {
      paths,
      components: { schemas: { ...helpDoc.components.schemas, ThingEditInput: editInput } },
    },
    { module: "thing", kind: "crud", area: "platform" },
  );
  const content = (suffix: string): string =>
    files.find((f) => f.path.endsWith(suffix))?.content ?? "";

  it("writes help and examples (not markers) to the messages, and copies them to the other languages as untranslated", () => {
    const en = JSON.parse(content("messages/en.json")) as {
      thing: Record<string, Record<string, string>>;
    };
    const es = JSON.parse(content("messages/es.json")) as {
      thing: Record<string, Record<string, string>>;
    };
    expect(en.thing.help?.code).toBe(
      "Unique key of the thing, used by the system and by every integration that refers to it.",
    );
    expect(en.thing.help?.kind).toBeUndefined(); // a short description is already the label
    expect(en.thing.examples).toEqual({ code: "WELCOME" });
    expect(es.thing.help?.code).toBe(en.thing.help?.code);
    expect(en.thing.helpMore).toBe("More about {field}");
    expect(es.thing.exampleWord).toBe("Ejemplo");
    const texts = (locale: string) =>
      files.find((f) => f.path.endsWith(`messages/${locale}.json`))?.texts;
    expect(texts("en")).toEqual({ language: "en", untranslated: [] });
    for (const locale of ["es", "pt-BR", "zh-CN", "ja"]) {
      expect(texts(locale)?.untranslated).toEqual(
        expect.arrayContaining(["title", "nav.title", "help.code", "examples.code"]),
      );
      expect(texts(locale)?.untranslated).not.toContain("exampleWord");
    }
  });

  it("shows the info-tip in the form and the detail", () => {
    expect(content("thing-form.generated.tsx")).toContain('help={t("help.code")}');
    expect(content("thing-form.generated.tsx")).toContain('example={t("examples.code")}');
    expect(content("thing-form.generated.tsx")).not.toContain('t("examples.kind")');
    expect(content("crud-pages.generated.tsx")).toContain("<InfoTip");
    expect(content("crud-pages.generated.tsx")).toContain('help: t("help.code")');
  });

  it("shows a create-only field as read-only text when editing", () => {
    const form = content("thing-form.generated.tsx");
    expect(form).toContain("row === undefined ? (");
    expect(form).toContain('t("fields.code")');
    expect(form).toContain("row.code ??");
    expect(form).not.toContain("row.name ??");
  });
});

describe("helpFields in the spec", () => {
  it("wires the info-tip for fields without a contract description, except the no-example ones", () => {
    const files = planFeature(crudDoc, {
      module: "thing",
      kind: "crud",
      area: "platform",
      helpFields: ["note", "active"],
      helpNoExample: ["active"],
    });
    const form = files.find((f) => f.path.endsWith("thing-form.generated.tsx"))?.content ?? "";
    expect(form).toContain('help={t("help.note")}');
    expect(form).toContain('example={t("examples.note")}');
    expect(form).not.toContain('example={t("examples.active")}');
  });
});

describe("select options, system rows and reasons", () => {
  const withReadOnly = {
    ...crudDoc,
    components: {
      schemas: {
        ...crudDoc.components.schemas,
        Thing: {
          properties: {
            ...crudDoc.components.schemas.Thing.properties,
            is_system: { type: "boolean" },
            language: { type: ["string", "null"] },
            parts: { type: ["array", "null"] },
          },
        },
        ThingInput: {
          properties: {
            ...crudDoc.components.schemas.ThingInput.properties,
            language: { type: ["string", "null"], maxLength: 10 },
            token: { type: "string", readOnly: true },
          },
        },
      },
    },
  };
  const files = planFeature(withReadOnly, {
    module: "thing",
    kind: "crud",
    area: "platform",
    fieldOptions: { language: "capabilities:notifications.languages" },
    protectedWhen: "is_system",
    reasons: { invalid_type: { en: "Bad type.", es: "Tipo malo." } },
  });
  const content = (suffix: string): string =>
    files.find((f) => f.path.endsWith(suffix))?.content ?? "";

  it("lets a field with no simple type be missing when the contract does not require it", () => {
    expect(content("schemas.generated.ts")).toContain("parts: z.unknown().optional(),");
  });

  it("takes the options of a field from the capabilities, with an empty option when optional", () => {
    const form = content("thing-form.generated.tsx");
    expect(form).toContain("capOptions.language");
    // A language is read with its name ("Español"), not with its code
    expect(form).toContain(
      "optionsOf(capOptions.language ?? [], row?.language, true, languageName)",
    );
    expect(content("crud-pages.generated.tsx")).toContain(
      'capabilityList(await loadCapabilities(), "notifications.languages")',
    );
  });

  it("leaves out the fields the contract marks readOnly", () => {
    expect(content("schemas.generated.ts")).not.toContain("token:");
    expect(content("thing-form.generated.tsx")).not.toContain('name="token"');
  });

  it("hides delete and shows a System badge on protected rows", () => {
    expect(content("crud-pages.generated.tsx")).toContain("row.is_system !== true");
    expect(content("crud-pages.generated.tsx")).toContain("<Badge");
    expect(content("thing-table.generated.tsx")).toContain("row.is_system === true");
    const es = JSON.parse(content("messages/es.json")) as { thing: Record<string, unknown> };
    expect(es.thing.protected).toBe("Sistema");
  });

  it("writes the reasons of the spec to the messages and uses them in the form and the delete dialog", () => {
    const en = JSON.parse(content("messages/en.json")) as {
      thing: { errors: { reasons: Record<string, string> } };
    };
    expect(en.thing.errors.reasons).toEqual({ invalid_type: "Bad type." });
    // The spec has the reason in English and Spanish: the other languages start in English, and it is marked
    expect(content("messages/es.json")).toContain('"invalid_type": "Tipo malo."');
    expect(content("messages/ja.json")).toContain('"invalid_type": "Bad type."');
    const marked = (locale: string) =>
      files
        .find((f) => f.path.endsWith(`messages/${locale}.json`))
        ?.texts?.untranslated.includes("errors.reasons.invalid_type");
    expect(marked("es")).toBe(false);
    expect(marked("ja")).toBe(true);
    expect(content("thing-delete.generated.tsx")).toContain("reasons[result.reason]");
    expect(content("thing-form.generated.tsx")).toContain("reasons[state.reason]");
  });

  it("refuses a protectedWhen field that the row does not have", () => {
    expect(() =>
      planFeature(crudDoc, {
        module: "thing",
        kind: "crud",
        area: "platform",
        protectedWhen: "zzz",
      }),
    ).toThrow(/protectedWhen/);
  });
});

describe("detailActions in the spec", () => {
  it("adds a hand-written button to the detail header, for who can edit", () => {
    const files = planFeature(crudDoc, {
      module: "thing",
      kind: "crud",
      area: "platform",
      detailActions: [{ component: "PingButton", file: "ping-button", permission: "update" }],
    });
    const pages = files.find((f) => f.path.endsWith("crud-pages.generated.tsx"))?.content ?? "";
    expect(pages).toContain('import { PingButton } from "./components/ping-button";');
    expect(pages).toContain('can(access.context, "thing.update") ? <PingButton id={id} />');
  });
});
