import { describe, expect, it } from "vitest";
import { allNav } from "./navigation";
import { CORE_SCREENS, MODULE_SCREENS } from "./switches";

/** Spec 130, 4.1: the menu and the inventory of switches agree, both ways. */
describe("the inventory of switches", () => {
  it("knows the module of every menu entry, or lists the entry as core", () => {
    const lost = allNav
      .filter((entry) =>
        entry.module === undefined
          ? !CORE_SCREENS.includes(entry.id)
          : MODULE_SCREENS[entry.module] === undefined,
      )
      .map((entry) => entry.id);
    expect(lost).toEqual([]);
  });

  it("lists every screen of a module under that module", () => {
    const listed = new Map(
      Object.entries(MODULE_SCREENS).flatMap(([name, row]) =>
        "screens" in row ? row.screens.map((id) => [id, name] as const) : [],
      ),
    );
    const wrong = allNav
      .filter((entry) => entry.module !== undefined && listed.get(entry.id) !== entry.module)
      .map((entry) => `${entry.id} (${entry.module ?? ""})`);
    expect(wrong).toEqual([]);
  });

  it("names only screens that exist and modules that bring them", () => {
    const byId = new Map(allNav.map((entry) => [entry.id, entry]));
    const missing = Object.entries(MODULE_SCREENS).flatMap(([name, row]) =>
      "screens" in row
        ? row.screens.filter((id) => byId.get(id)?.module !== name).map((id) => `${name}: ${id}`)
        : [],
    );
    expect(missing).toEqual([]);
    expect(CORE_SCREENS.filter((id) => byId.get(id)?.module !== undefined)).toEqual([]);
  });
});
