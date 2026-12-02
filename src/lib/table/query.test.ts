import { describe, expect, it } from "vitest";
import {
  ariaSort,
  buildTableHref,
  hasActiveFilters,
  nextSort,
  pageCount,
  parseTableState,
  toBackendQuery,
  withChange,
} from "./query";

const spec = {
  sorts: ["email", "created_date"],
  filters: ["role_code", "account_status"],
  defaultSort: { sort: "created_date", order: "desc" as const },
};

describe("parseTableState", () => {
  it("uses the defaults for an empty query", () => {
    expect(parseTableState({}, spec)).toEqual({
      page: 1,
      size: 25,
      sort: "created_date",
      order: "desc",
      q: "",
      filters: {},
      hidden: [],
    });
  });

  it("reads every parameter and ignores what is unknown or out of range", () => {
    const state = parseTableState(
      {
        page: "3",
        size: "50",
        sort: "email",
        order: "desc",
        q: "  ana  ",
        role_code: "admin",
        account_status: "",
        hide: "phone,bad value,created",
        other: "x",
      },
      spec,
    );
    expect(state).toMatchObject({
      page: 3,
      size: 50,
      sort: "email",
      order: "desc",
      q: "ana",
      filters: { role_code: "admin" },
      hidden: ["phone", "created"],
    });
    const bad = parseTableState(
      { page: "0", size: "abc", sort: "nope", order: "sideways", q: ["a", "b"] },
      spec,
    );
    expect(bad).toMatchObject({ page: 1, size: 25, sort: "created_date", order: "desc", q: "a" });
    expect(parseTableState({ size: "9999" }, spec).size).toBe(200);
    expect(parseTableState({ sort: "email" }, spec).order).toBe("asc");
    expect(parseTableState({ sort: "email", order: "asc" }, spec).order).toBe("asc");
    expect(parseTableState({ q: "x".repeat(500) }, spec).q).toHaveLength(200);
    expect(parseTableState({ role_code: "y".repeat(101) }, spec).filters).toEqual({});
    expect(parseTableState({}, { sorts: [], filters: [] })).toMatchObject({ sort: null });
  });
});

describe("buildTableHref", () => {
  it("leaves the defaults out", () => {
    expect(buildTableHref("/platform/users", parseTableState({}, spec), spec)).toBe(
      "/platform/users",
    );
  });

  it("writes search, filters, sort, size, page and hidden columns", () => {
    const state = withChange(parseTableState({}, spec), {
      q: "ana",
      filters: { role_code: "admin" },
      sort: "email",
      order: "asc",
      size: 50,
      hidden: ["phone"],
    });
    const href = buildTableHref("/platform/users", { ...state, page: 2 }, spec);
    const query = new URL(href, "http://x").searchParams;
    expect(Object.fromEntries(query)).toEqual({
      q: "ana",
      role_code: "admin",
      sort: "email",
      order: "asc",
      size: "50",
      page: "2",
      hide: "phone",
    });
    expect(parseTableState(Object.fromEntries(query), spec)).toEqual({ ...state, page: 2 });
  });

  it("keeps an explicit 'no sort' and the default sort short", () => {
    const none = { ...parseTableState({}, spec), sort: null };
    expect(buildTableHref("/p", none, spec)).toBe("/p?sort=");
    expect(parseTableState({ sort: "" }, { ...spec, defaultSort: undefined }).sort).toBeNull();
    expect(buildTableHref("/p", none, { sorts: [], filters: [] })).toBe("/p");
  });
});

describe("helpers", () => {
  it("builds the backend query", () => {
    const state = parseTableState({ q: "a", role_code: "admin", sort: "email" }, spec);
    expect(toBackendQuery(state)).toEqual({
      page: 1,
      size: 25,
      sort: "email",
      order: "asc",
      q: "a",
      role_code: "admin",
    });
    expect(toBackendQuery({ ...state, sort: null, q: "", filters: {} })).toEqual({
      page: 1,
      size: 25,
    });
  });

  it("counts pages", () => {
    expect(pageCount(0, 25)).toBe(1);
    expect(pageCount(26, 25)).toBe(2);
    expect(pageCount(50, 25)).toBe(2);
    expect(pageCount(5, 0)).toBe(5);
  });

  it("cycles the sort: ascending, descending, none", () => {
    const a = nextSort({ sort: null, order: "asc" }, "email");
    expect(a).toEqual({ sort: "email", order: "asc" });
    const d = nextSort(a, "email");
    expect(d).toEqual({ sort: "email", order: "desc" });
    expect(nextSort(d, "email")).toEqual({ sort: null, order: "asc" });
    expect(nextSort(d, "other")).toEqual({ sort: "other", order: "asc" });
  });

  it("describes aria-sort", () => {
    expect(ariaSort({ sort: "email", order: "asc" }, "email")).toBe("ascending");
    expect(ariaSort({ sort: "email", order: "desc" }, "email")).toBe("descending");
    expect(ariaSort({ sort: "email", order: "desc" }, "other")).toBe("none");
  });

  it("goes back to page one on a change, except when the page itself changes", () => {
    const base = { ...parseTableState({ page: "4" }, spec) };
    expect(withChange(base, { q: "x" }).page).toBe(1);
    expect(withChange(base, { page: 5 }).page).toBe(5);
    expect(withChange(base, { hidden: ["a"] }).page).toBe(4);
    expect(hasActiveFilters(base)).toBe(false);
    expect(hasActiveFilters({ ...base, q: "x" })).toBe(true);
    expect(hasActiveFilters({ ...base, filters: { a: "b" } })).toBe(true);
  });
});
