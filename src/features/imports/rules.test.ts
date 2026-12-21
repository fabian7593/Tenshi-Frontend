import { describe, expect, it } from "vitest";
import { canImport, choiceOf, isFinished, missingFields, sharedColumns } from "./rules";

const columns = [
  { field: "name", label: "Name", required: true, header: "Full name" },
  { field: "email", label: "Email", required: true, header: null },
  { field: "phone", label: "Phone", required: false, header: null },
];

describe("the steps of an import", () => {
  it("starts from the columns the backend matched by their names", () => {
    expect(choiceOf(columns)).toEqual({ name: "Full name", email: "", phone: "" });
  });

  it("needs a column for every required field", () => {
    expect(missingFields(columns, { name: "Full name", email: "", phone: "" })).toEqual(["email"]);
    expect(missingFields(columns, { name: "Full name", email: "Mail", phone: "" })).toEqual([]);
  });

  it("warns when two fields take the same column", () => {
    expect(sharedColumns({ name: "A", email: "A", phone: "" }).sort()).toEqual(["email", "name"]);
    expect(sharedColumns({ name: "A", email: "B", phone: "" })).toEqual([]);
  });

  it("starts only with every column and at least one good row", () => {
    expect(canImport({ missing: [], good_rows: 3 })).toBe(true);
    expect(canImport({ missing: ["email"], good_rows: 3 })).toBe(false);
    expect(canImport({ missing: [], good_rows: 0 })).toBe(false);
  });

  it("stops asking once the import ended", () => {
    expect(isFinished("completed")).toBe(true);
    expect(isFinished("failed")).toBe(true);
    expect(isFinished("running")).toBe(false);
  });
});
