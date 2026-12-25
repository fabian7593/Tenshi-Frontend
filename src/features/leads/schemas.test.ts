import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  LEADS_TABLE,
  LEAD_KINDS,
  LEAD_STATUSES,
  leadChangeSchema,
  leadFormSchema,
} from "./schemas";

/**
 * The contract says what the backend takes, but not the shape of its answers, so the types of this feature are written by
 * hand like the ones of the others. This is what keeps them from drifting apart after a `tf contract sync`.
 */
interface Field {
  enum?: string[];
  maxLength?: number;
}
interface Operation {
  parameters?: { name: string; schema: Field }[];
  requestBody?: {
    content: { "application/json": { schema: { properties: Record<string, Field> } } };
  };
}
const { paths } = JSON.parse(readFileSync("contract/openapi.json", "utf8")) as {
  paths: Record<string, Record<string, Operation>>;
};
const bodyOf = (path: string, method: string): Record<string, Field> =>
  paths[path]?.[method]?.requestBody?.content["application/json"].schema.properties ?? {};

const form = { kind: "demo", email: "nora@clinic.example", name: "Nora" };
const fits = (field: string, length: number): boolean =>
  leadFormSchema.safeParse({ ...form, [field]: "a".repeat(length) }).success;

describe("the contacts and the contract of the backend", () => {
  const sent = bodyOf("/leads", "post");

  it("asks for the same kinds, and lets through exactly what the backend takes", () => {
    expect(sent.kind?.enum).toEqual([...LEAD_KINDS]);
    for (const field of ["name", "company", "message"]) {
      const most = sent[field]?.maxLength ?? 0;
      expect(most, field).toBeGreaterThan(0);
      expect(fits(field, most), `${field} of ${String(most)}`).toBe(true);
      expect(fits(field, most + 1), `${field} of ${String(most + 1)}`).toBe(false);
    }
  });

  it("follows a contact with the same statuses and the same room for the notes", () => {
    const { status, notes } = bodyOf("/leads/edit", "put");
    expect(status?.enum).toEqual([...LEAD_STATUSES]);
    const change = (length: number) =>
      leadChangeSchema.safeParse({ id: "1", status: "new", notes: "a".repeat(length) }).success;
    expect(change(notes?.maxLength ?? 0)).toBe(true);
    expect(change((notes?.maxLength ?? 0) + 1)).toBe(false);
  });

  it("sorts and filters only by what the list accepts", () => {
    const parameters = paths["/leads/get_all"]?.get?.parameters ?? [];
    const names = parameters.map((one) => one.name);
    const sorts = parameters.find((one) => one.name === "sort")?.schema.enum ?? [];
    expect(sorts).toEqual(expect.arrayContaining([...LEADS_TABLE.sorts]));
    expect(names).toEqual(expect.arrayContaining(["q", ...LEADS_TABLE.filters]));
  });
});
