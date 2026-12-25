import { describe, expect, it } from "vitest";
import { planFeature, runGenerate, type OpenApiDoc } from "./generate";
import { areaOf, relationsOf, targetsOf } from "./generate-tables";
import type { CliIo } from "./io";

/** A module with two tables, one pointing to the other: what `npm run tenshi generate -- --spec` of the backend writes. */
const list = (tag: string, row: string, permission: string) => ({
  get: {
    tags: [tag],
    "x-permission": permission,
    responses: {
      "200": {
        content: {
          "application/json": {
            schema: { properties: { data: { items: { $ref: `#/components/schemas/${row}` } } } },
          },
        },
      },
    },
  },
});
const write = (method: "post" | "put", permission: string, row: string, required: string[]) => ({
  [method]: {
    tags: ["bookings"],
    "x-permission": permission,
    ...(method === "put" ? { parameters: [{ name: "id", in: "query" }] } : {}),
    requestBody: {
      content: {
        "application/json": {
          schema: { allOf: [{ $ref: `#/components/schemas/${row}Input` }, { required }] },
        },
      },
    },
  },
});
const appointment = {
  client_name: { type: "string", maxLength: 255 },
  starts_at: { type: "string", format: "date-time" },
  day: { type: ["string", "null"], format: "date" },
  status: { type: "string", enum: ["pending", "in_progress"] },
  notes: { type: ["string", "null"], "x-multiline": true },
  service_id: { type: "integer", "x-relation": "BarberService" },
  price: { type: "number" },
};
const doc: OpenApiDoc = {
  paths: {
    "/appointment/get_all": list("bookings", "Appointment", "appointment.get_all"),
    "/appointment/get": {
      get: { tags: ["bookings"], "x-permission": "appointment.get_by_id" },
    },
    "/appointment/add": write("post", "appointment.create", "Appointment", [
      "client_name",
      "starts_at",
      "service_id",
    ]),
    "/appointment/add_multiple": write("post", "appointment.create", "Appointment", []),
    "/appointment/edit": write("put", "appointment.update", "Appointment", ["client_name"]),
    "/barberservice/get_all": list("bookings", "BarberService", "barber_service.get_all"),
    "/barberservice/get": {
      get: { tags: ["bookings"], "x-permission": "barber_service.get_by_id" },
    },
    "/Notification/get_all": list("notification", "Notification", "notification.get_all"),
    "/usernotification/get_all": list(
      "notification",
      "UserNotification",
      "user_notification.get_all",
    ),
  },
  components: {
    schemas: {
      Appointment: {
        "x-title-plural": "Appointments",
        properties: {
          id: { type: "integer" },
          ...appointment,
          user_id: { type: ["string", "null"] },
          created_date: { type: "string", format: "date-time" },
        },
      },
      AppointmentInput: { properties: appointment },
      BarberService: {
        "x-title-plural": "Barber services",
        properties: {
          id: { type: "integer" },
          picture_url: { type: "string" },
          name: { type: "string" },
        },
      },
      Notification: { properties: { id: { type: "integer" }, code: { type: "string" } } },
      UserNotification: { properties: { id: { type: "integer" }, code: { type: "string" } } },
    },
  },
};

describe("the screens of a module", () => {
  it("gives one screen to each table when none is called like the module", () => {
    expect(targetsOf(doc, "bookings").targets).toEqual([
      { module: "appointment", tag: "bookings" },
      { module: "barber-service", tag: "bookings" },
    ]);
  });

  it("finds a table however its name is written", () => {
    for (const name of ["BarberService", "barber_service", "barber-service", "barberservice"])
      expect(targetsOf(doc, name).targets).toEqual([{ module: "barber-service", tag: "bookings" }]);
  });

  it("keeps the table called like the module, and says which others there are", () => {
    const found = targetsOf(doc, "notification");
    expect(found.targets).toEqual([{ module: "notification" }]);
    expect(found.others).toEqual(["user-notification"]);
  });

  it("says the names that exist when it does not know one", () => {
    const found = targetsOf(doc, "services");
    expect(found.targets).toEqual([]);
    expect(found.known).toEqual(
      expect.arrayContaining(["bookings", "appointment", "barber-service", "notification"]),
    );
  });

  it.each(["\n", "\r\n"])(
    "writes and registers every screen of the module (line ending %j)",
    async (eol) => {
      const written = new Map<string, string>([
        ["contract/openapi.json", JSON.stringify(doc)],
        [
          "src/features/navigation.ts",
          [
            'import { aNav } from "./a/nav";',
            "export const allNav = [",
            "  ...aNav,",
            "];",
            "",
          ].join(eol),
        ],
        [
          "src/messages/features.ts",
          ["  en: [", "    x,", "  ],", "  es: [", "    y,", "  ],", ""].join(eol),
        ],
      ]);
      const said: string[] = [];
      const formatted: string[] = [];
      const io = {
        cwd: "",
        env: {},
        format: (path: string, text: string) => {
          formatted.push(path);
          return Promise.resolve(text);
        },
        out: (line: string) => said.push(line),
        err: (line: string) => said.push(line),
        files: {
          join: (...parts: string[]) => parts.filter((part) => part !== "").join("/"),
          read: (path: string) => written.get(path) ?? null,
          exists: (path: string) => written.has(path),
          write: (path: string, text: string) => written.set(path, text),
        },
      } as unknown as CliIo;
      expect(await runGenerate(["feature", "bookings", "--kind=crud", "--area=org"], io)).toBe(0);
      expect(said[0]).toContain("one screen for each: appointment, barber-service");
      expect(written.has("src/app/(shell)/org/appointment/page.tsx")).toBe(true);
      expect(written.has("src/app/(shell)/org/barber-service/page.tsx")).toBe(true);
      const nav = written.get("src/features/navigation.ts") ?? "";
      expect(nav).toContain(
        ["  ...aNav,", "  ...appointmentNav,", "  ...barberServiceNav,", "];"].join(eol),
      );
      // The menu entry of a table belongs to the module of the backend: it hides when that module is off
      expect(written.get("src/features/barber-service/nav.generated.ts")).toContain(
        'module: "bookings"',
      );
      const texts = written.get("src/messages/features.ts") ?? "";
      for (const name of [
        "appointment/messages/en",
        "appointment/messages/es",
        "barber-service/messages/es",
      ])
        expect(texts).toContain(`import("../features/${name}.json")`);
      expect(texts.split(eol)).toHaveLength(11);
      // Every file goes through the formatter of the project, so `npm run format:check` passes afterwards
      expect(formatted).toContain(
        "src/features/appointment/components/appointment-form.generated.tsx",
      );
      expect(JSON.parse(written.get(".tenshi-frontend/specs/barber-service.json") ?? "")).toEqual({
        module: "barber-service",
        tag: "bookings",
        kind: "crud",
        area: "org",
      });
      expect(await runGenerate(["feature", "nothing"], io)).toBe(1);
      expect(said.at(-1)).toContain("barber-service");
    },
  );
});

describe("the columns nobody chose", () => {
  const spec = { module: "patient", kind: "read-only" as const, area: "app" as const };
  const row = {
    id: { type: "integer" },
    name: { type: "string" },
    weight: { type: ["integer", "null"] },
    visit_at: { type: ["string", "null"], format: "date-time" },
    created_date: { type: "string", format: "date-time" },
    updated_date: { type: ["string", "null"], format: "date-time" },
  };
  const tableOf = () =>
    planFeature(
      {
        paths: { "/patient/get_all": list("patient", "Patient", "patient.get_all") },
        components: { schemas: { Patient: { properties: row } } },
      },
      spec,
    ).find((file) => file.path.endsWith("patient-table.generated.tsx"))?.content ?? "";

  it("leaves out the date of the last change, which is empty in a new row", () => {
    expect(tableOf()).toContain('id: "created_date"');
    expect(tableOf()).not.toContain('id: "updated_date"');
  });

  it("shows a line for what is empty, and a 0 as a 0", () => {
    expect(tableOf()).toContain('cell: (row) => row.weight ?? "—",');
    expect(tableOf()).toMatch(/cell: \(row\) => \(row\.visit_at === null .*\) \|\| "—",/);
  });

  it("hides on a small screen the last ones first, and none on a laptop", () => {
    const seen = [...tableOf().matchAll(/priority: (\d)/g)].map((match) => Number(match[1]));
    expect(seen).toEqual([2, 2, 3]);
  });
});

describe("the area nobody said", () => {
  const withRows = (rows?: string) =>
    ({
      paths: {
        "/patient/get_all": {
          get: {
            tags: ["pets"],
            responses: {
              "200": {
                content: {
                  "application/json": {
                    schema: {
                      properties: {
                        data: { type: "array", items: { $ref: "#/components/schemas/Patient" } },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      components: {
        schemas: { Patient: { properties: {}, ...(rows && { "x-rows": rows }) } },
      },
    }) as unknown as Parameters<typeof areaOf>[0];

  it.each([
    ["organization", "app"],
    ["person", "app"],
    ["organization_person", "app"],
    [undefined, "platform"],
  ])("rows of %s: %s", (rows, area) => {
    expect(areaOf(withRows(rows), { module: "patient", tag: "pets" })).toBe(area);
    expect(areaOf(withRows(rows), { module: "pets" })).toBe(area);
  });

  it("a module without a list is of the platform", () => {
    expect(areaOf({ paths: {} }, { module: "thing" })).toBe("platform");
  });
});

describe("a table that points to another one", () => {
  const files = planFeature(doc, {
    module: "appointment",
    tag: "bookings",
    kind: "crud",
    area: "org",
  });
  const content = (suffix: string) => files.find((f) => f.path.endsWith(suffix))?.content ?? "";

  it("knows where the rows come from and which field names them", () => {
    expect(relationsOf(doc, appointment)).toEqual({
      service_id: {
        field: "service_id",
        list: "/barberservice/get_all",
        get: "/barberservice/get",
        permission: "barber_service.get_all",
        label: "name",
      },
    });
    expect(relationsOf(doc, { a: { type: "integer", "x-relation": "Missing" } })).toEqual({});
    expect(relationsOf(doc, appointment, { service_id: "picture_url" }).service_id?.label).toBe(
      "picture_url",
    );
  });

  it("lets a person choose the row by its name, and never asks for an id", () => {
    const form = content("appointment-form.generated.tsx");
    expect(form).toContain('<RelatedSelect {...control} name="service_id"');
    expect(form).toContain('searchAppointmentRelatedAction("service_id", text)');
    expect(content("crud-pages.generated.tsx")).toContain(
      "related={await relatedChoices(access, APPOINTMENT_RELATIONS, found.value)}",
    );
    // The id is still sent as the number the backend takes
    expect(content("schemas.generated.ts")).toContain(
      'service_id: z.number({ error: "required" }),',
    );
    expect(content("actions.generated.ts")).toContain("searchRelated(");
  });

  it("shows the name in the list and in the detail, without sorting by the id", () => {
    const table = content("appointment-table.generated.tsx");
    expect(table).toContain('names.service_id?.[String(row.service_id)] ?? ""');
    expect(table).not.toContain('sortKey: "service_id"');
    expect(content("crud-pages.generated.tsx")).toContain(
      "names.service_id?.[String(row.service_id)]",
    );
    const en = JSON.parse(content("messages/en.json")) as {
      appointment: { fields: Record<string, string>; description: string };
    };
    expect(en.appointment.fields.service_id).toBe("Service");
    expect(en.appointment.description).toBe("The appointments of your company.");
  });

  it("chooses dates in a calendar, in the time zone of the app", () => {
    const form = content("appointment-form.generated.tsx");
    expect(form).toContain('<DatePicker {...control} kind="datetime-local"');
    expect(form).toContain('name="starts_at" value={instantIn(startsAt, zone)}');
    expect(form).toContain('<DatePicker {...control} name="day"');
    expect(form).toContain('<Textarea {...control} name="notes"');
    expect(form).toContain('type="number" step="any"');
  });

  it("reads the values of an enum in words, in the form, the list and the detail", () => {
    const en = JSON.parse(content("messages/en.json")) as {
      appointment: { values: Record<string, Record<string, string>> };
    };
    expect(en.appointment.values.status).toEqual({
      pending: "Pending",
      in_progress: "In progress",
    });
    for (const file of ["appointment-form.generated.tsx", "crud-pages.generated.tsx"])
      expect(content(file)).toContain('valueText("status", ');
    const es = files.find((f) => f.path.endsWith("messages/es.json"));
    expect(es?.texts?.untranslated).toContain("values.status.in_progress");
  });

  it("translates the dates every table has, and leaves the words of the module for a person", () => {
    const es = files.find((f) => f.path.endsWith("messages/es.json"));
    const { appointment } = JSON.parse(es?.content ?? "{}") as {
      appointment: { fields: Record<string, string> };
    };
    expect(appointment.fields.created_date).toBe("Creado");
    expect(es?.texts?.untranslated).toContain("fields.client_name");
    expect(es?.texts?.untranslated).not.toContain("fields.created_date");
  });

  it("shows no id of an owner and writes no action for many rows", () => {
    expect(content("crud-pages.generated.tsx")).not.toContain("user_id");
    expect(content("appointment-table.generated.tsx")).not.toContain("user_id");
    expect(content("actions.generated.ts")).not.toContain("Multiple");
  });
});
